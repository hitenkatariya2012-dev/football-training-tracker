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

    try {
        // Navigate to the app
        await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 30000 });
        await page.waitForSelector('.app', { timeout: 10000 });

        // Test 1: Check initial state - dashboard should be visible
        const dashboardPage = await page.$('#dashboardPage');
        const isDashboardVisible = await dashboardPage.isVisible();
        console.log('Test 1 - Dashboard visible:', isDashboardVisible);

        // Test 2: Check sidebar navigation exists
        const navItems = await page.$$('.nav-item');
        console.log('Test 2 - Navigation items count:', navItems.length);

        // Test 3: Click on Sessions page
        await page.click('[data-page="sessions"]');
        await page.waitForTimeout(300);
        const sessionsPage = await page.$('#sessionsPage');
        const isSessionsVisible = await sessionsPage.isVisible();
        console.log('Test 3 - Sessions page visible:', isSessionsVisible);

        // Test 4: Click on History page
        await page.click('[data-page="history"]');
        await page.waitForTimeout(300);
        const historyPage = await page.$('#historyPage');
        const isHistoryVisible = await historyPage.isVisible();
        console.log('Test 4 - History page visible:', isHistoryVisible);

        // Test 5: Click on Analytics page
        await page.click('[data-page="analytics"]');
        await page.waitForTimeout(300);
        const analyticsPage = await page.$('#analyticsPage');
        const isAnalyticsVisible = await analyticsPage.isVisible();
        console.log('Test 5 - Analytics page visible:', isAnalyticsVisible);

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
        console.log('Test 6 - Session saved');

        // Test 7: Verify session appears in recent sessions
        await page.waitForTimeout(500);
        const recentSessions = await page.$$('.session-item');
        console.log('Test 7 - Recent sessions count:', recentSessions.length);

        // Test 8: Go to Sessions page and verify table
        await page.click('[data-page="sessions"]');
        await page.waitForTimeout(500);
        const tableRows = await page.$$('.sessions-table tbody tr');
        console.log('Test 8 - Sessions table rows:', tableRows.length);

        // Test 9: Test filter
        await page.selectOption('#categoryFilter', 'technical');
        await page.waitForTimeout(300);
        const filteredRows = await page.$$('.sessions-table tbody tr');
        console.log('Test 9 - Filtered rows (technical):', filteredRows.length);

        // Test 10: Test theme toggle
        await page.click('#themeToggle');
        await page.waitForTimeout(300);
        const theme = await page.getAttribute('html', 'data-theme');
        console.log('Test 10 - Theme after toggle:', theme);

        // Test 11: Test edit session
        await page.click('.sessions-table .edit-btn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.fill('#sessionTitle', 'Updated Passing Drills');
        await page.click('#saveBtn');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        console.log('Test 11 - Session edited');

        // Test 12: Test delete session
        await page.click('.sessions-table .delete-btn');
        await page.waitForFunction(() => document.getElementById('deleteModal').classList.contains('active'), { timeout: 5000 });
        await page.click('#deleteConfirm');
        await page.waitForFunction(() => !document.getElementById('deleteModal').classList.contains('active'), { timeout: 5000 });
        console.log('Test 12 - Session deleted');

        // Test 13: Verify localStorage persistence after reload
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('.app', { timeout: 10000 });
        const storageCount = await page.textContent('#storageInfo');
        console.log('Test 13 - Storage info after reload:', storageCount);

        // Test 14: Check analytics page renders charts
        await page.click('[data-page="analytics"]');
        await page.waitForTimeout(500);
        const canvases = await page.$$('.analytics-card canvas');
        console.log('Test 14 - Analytics canvases:', canvases.length);

        // Summary
        console.log('\n=== Test Summary ===');
        console.log('Errors captured:', errors.length);
        if (errors.length > 0) {
            errors.forEach(e => console.error('  -', e));
        }

        const tests = [
            isDashboardVisible,
            navItems.length >= 4,
            isSessionsVisible,
            isHistoryVisible,
            isAnalyticsVisible,
            recentSessions.length > 0,
            tableRows.length > 0,
            filteredRows.length > 0,
            theme === 'light',
            storageCount.includes('session')
        ];

        const passed = tests.filter(Boolean).length;
        console.log(`Tests passed: ${passed}/${tests.length}`);

        if (passed === tests.length && errors.length === 0) {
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