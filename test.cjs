const { chromium } = require('playwright');
const http = require('http');
const serveStatic = require('serve-handler');
const path = require('path');

async function testApp() {
    // Start a simple HTTP server
    const server = http.createServer((req, res) => {
        serveStatic(req, res, { public: path.join(__dirname) });
    });

    await new Promise(resolve => server.listen(0, resolve));
    const port = server.address().port;
    const baseUrl = `http://localhost:${port}`;

    console.log(`Server running on ${baseUrl}`);

    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    const errors = [];
    page.on('console', msg => {
        if (msg.type() === 'error') {
            errors.push(msg.text());
        }
    });

    page.on('pageerror', error => {
        errors.push(error.message);
    });

    // Track all test results
    const testResults = [];

    function assert(condition, testName) {
        const passed = Boolean(condition);
        testResults.push({ name: testName, passed });
        console.log(`${passed ? '✅' : '❌'} ${testName}: ${passed ? 'PASS' : 'FAIL'}`);
        return passed;
    }

    try {
        // Navigate to the app
        await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 30000 });
        await page.waitForSelector('.app', { timeout: 10000 });

        // Test 1: Check initial state - dashboard should be visible
        const dashboardPage = await page.$('#dashboardPage');
        const isDashboardVisible = await dashboardPage.isVisible();
        assert(isDashboardVisible, 'Test 1 - Dashboard visible');

        // Test 2: Check sidebar navigation exists
        const navItems = await page.$$('.nav-item');
        assert(navItems.length >= 4, `Test 2 - Navigation items count (${navItems.length} >= 4)`);

        // Test 3: Click on Sessions page
        await page.click('[data-page="sessions"]');
        await page.waitForTimeout(300);
        const sessionsPage = await page.$('#sessionsPage');
        const isSessionsVisible = await sessionsPage.isVisible();
        assert(isSessionsVisible, 'Test 3 - Sessions page visible');

        // Test 4: Click on History page
        await page.click('[data-page="history"]');
        await page.waitForTimeout(300);
        const historyPage = await page.$('#historyPage');
        const isHistoryVisible = await historyPage.isVisible();
        assert(isHistoryVisible, 'Test 4 - History page visible');

        // Test 5: Click on Analytics page
        await page.click('[data-page="analytics"]');
        await page.waitForTimeout(300);
        const analyticsPage = await page.$('#analyticsPage');
        const isAnalyticsVisible = await analyticsPage.isVisible();
        assert(isAnalyticsVisible, 'Test 5 - Analytics page visible');

        // Test 6: Go back to dashboard and add a session
        await page.click('[data-page="dashboard"]');
        await page.waitForTimeout(300);

        // Click Add Session button
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });

        // Fill form
        await page.waitForTimeout(200);
        const today = new Date().toISOString().split('T')[0];
        await page.fill('#sessionDate', today);
        await page.fill('#sessionTitle', 'Passing Drills');
        await page.selectOption('#sessionCategory', 'technical');
        await page.fill('#sessionDuration', '90');
        await page.selectOption('#sessionIntensity', 'high');
        await page.fill('#sessionNotes', 'Focus on first touch and accuracy');

        // Submit
        await page.click('#saveBtn');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(500);

        // Verify session was saved to LocalStorage
        const savedSession = await page.evaluate(() => {
            const data = localStorage.getItem('football_training_sessions');
            return data ? JSON.parse(data) : [];
        });
        const sessionSaved = savedSession.length === 1 && savedSession[0].title === 'Passing Drills';
        assert(sessionSaved, 'Test 6 - Session saved to LocalStorage');

        // Test 7: Verify session appears in recent sessions
        await page.waitForTimeout(500);
        const recentSessions = await page.$$('.session-item');
        assert(recentSessions.length > 0, `Test 7 - Recent sessions count (${recentSessions.length} > 0)`);

        // Test 8: Go to Sessions page and verify table
        await page.click('[data-page="sessions"]');
        await page.waitForTimeout(500);
        const tableRows = await page.$$('.sessions-table tbody tr');
        assert(tableRows.length > 0, `Test 8 - Sessions table rows (${tableRows.length} > 0)`);

        // Test 9: Test filter
        await page.selectOption('#categoryFilter', 'technical');
        await page.waitForTimeout(300);
        const filteredRows = await page.$$('.sessions-table tbody tr');
        assert(filteredRows.length > 0, `Test 9 - Filtered rows technical (${filteredRows.length} > 0)`);

        // Test 10: Test theme toggle
        await page.click('#themeToggle');
        await page.waitForTimeout(300);
        const theme = await page.getAttribute('html', 'data-theme');
        assert(theme === 'light', `Test 10 - Theme after toggle (${theme} === 'light')`);

        // Test 11: Test edit session
        await page.click('.sessions-table .edit-btn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.fill('#sessionTitle', 'Updated Passing Drills');
        await page.click('#saveBtn');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });

        // Verify session was updated in LocalStorage
        const editedSession = await page.evaluate(() => {
            const data = localStorage.getItem('football_training_sessions');
            return data ? JSON.parse(data) : [];
        });
        const sessionEdited = editedSession.length === 1 && editedSession[0].title === 'Updated Passing Drills';
        assert(sessionEdited, 'Test 11 - Session edited in LocalStorage');

        // Test 12: Test delete session
        await page.click('.sessions-table .delete-btn');
        await page.waitForFunction(() => document.getElementById('deleteModal').classList.contains('active'), { timeout: 5000 });
        await page.click('#deleteConfirm');
        await page.waitForFunction(() => !document.getElementById('deleteModal').classList.contains('active'), { timeout: 5000 });

        // Verify session was deleted from LocalStorage and table
        await page.waitForTimeout(300);
        const deletedSession = await page.evaluate(() => {
            const data = localStorage.getItem('football_training_sessions');
            return data ? JSON.parse(data) : [];
        });
        const tableRowsAfterDelete = await page.$$('.sessions-table tbody tr');
        const sessionDeleted = deletedSession.length === 0 && tableRowsAfterDelete.length === 0;
        assert(sessionDeleted, 'Test 12 - Session deleted from LocalStorage and table');

        // Test 13: Verify LocalStorage persistence after reload
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('.app', { timeout: 10000 });
        const storageCount = await page.textContent('#storageInfo');
        const persistenceWorks = storageCount.includes('0 session');
        assert(persistenceWorks, `Test 13 - LocalStorage persistence after reload ("${storageCount}")`);

        // Test 14: Check analytics page renders all 4 charts
        await page.click('[data-page="analytics"]');
        await page.waitForTimeout(500);
        const canvases = await page.$$('.analytics-card canvas');
        assert(canvases.length === 4, `Test 14 - Analytics canvases count (${canvases.length} === 4)`);

        // Summary
        console.log('\n=== Test Summary ===');
        console.log('Errors captured:', errors.length);
        if (errors.length > 0) {
            errors.forEach(e => console.error('  -', e));
        }

        const passed = testResults.filter(t => t.passed).length;
        const total = testResults.length;
        console.log(`Tests passed: ${passed}/${total}`);

        testResults.forEach(t => {
            console.log(`  ${t.passed ? '✅' : '❌'} ${t.name}`);
        });

        if (passed === total && errors.length === 0) {
            console.log('\n✅ ALL TESTS PASSED!');
            process.exit(0);
        } else {
            console.log('\n❌ SOME TESTS FAILED');
            process.exit(1);
        }

    } catch (error) {
        console.error('Test error:', error);
        errors.push(error.message);
        process.exit(1);
    } finally {
        await browser.close();
        server.close();
    }
}

testApp().catch(console.error);