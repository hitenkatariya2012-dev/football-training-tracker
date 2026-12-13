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
        } else if (msg.type() === 'log') {
            console.log('Browser console:', msg.text());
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

        // ========================================
        // NAVIGATION TESTS
        // ========================================

        // Test 1: Check initial state - dashboard should be visible
        const dashboardPage = await page.$('#dashboardPage');
        const isDashboardVisible = await dashboardPage.isVisible();
        assert(isDashboardVisible, 'Test 1 - Dashboard visible on load');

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

        // Test 6: Verify active nav item has aria-current
        await page.click('[data-page="dashboard"]');
        await page.waitForTimeout(300);
        const activeNav = await page.$('.nav-item[aria-current="page"]');
        assert(activeNav !== null, 'Test 6 - Active nav item has aria-current="page"');

        // ========================================
        // SESSION CRUD TESTS
        // ========================================

        // Test 7: Go back to dashboard and add a session
        await page.click('[data-page="dashboard"]');
        await page.waitForTimeout(300);

        // Click Add Session button
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });

        // Verify modal has proper ARIA attributes
        const modal = await page.$('#sessionModal');
        const modalRole = await modal.getAttribute('role');
        const modalAriaModal = await modal.getAttribute('aria-modal');
        const modalAriaHidden = await modal.getAttribute('aria-hidden');
        assert(modalRole === 'dialog' && modalAriaModal === 'true' && modalAriaHidden === 'false',
            'Test 7 - Session modal has proper ARIA attributes (role=dialog, aria-modal=true, aria-hidden=false)');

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
        await page.waitForTimeout(1000);
        // Check if modal is still open and why
        const modalStillOpen = await page.$eval('#sessionModal', el => el.classList.contains('active'));
        console.log('Modal still open after save:', modalStillOpen);
        if (modalStillOpen) {
            // Check for toast messages
            const toast = await page.$('.toast');
            if (toast) {
                const toastText = await toast.textContent();
                console.log('Toast message:', toastText);
            }
            // Check form values
            const formData = await page.evaluate(() => ({
                date: document.getElementById('sessionDate').value,
                title: document.getElementById('sessionTitle').value,
                category: document.getElementById('sessionCategory').value,
                duration: document.getElementById('sessionDuration').value,
                intensity: document.getElementById('sessionIntensity').value,
                notes: document.getElementById('sessionNotes').value
            }));
            console.log('Form data:', formData);
            
            // Debug storage.add directly
            const debugResult = await page.evaluate(() => {
                const sessionData = {
                    id: '',
                    date: document.getElementById('sessionDate').value,
                    category: document.getElementById('sessionCategory').value,
                    title: document.getElementById('sessionTitle').value.trim(),
                    duration: parseInt(document.getElementById('sessionDuration').value),
                    intensity: document.getElementById('sessionIntensity').value,
                    notes: document.getElementById('sessionNotes').value.trim(),
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                };
                
                // Test utils functions directly
                const generatedId = utils.generateId();
                console.log('Generated ID:', generatedId);
                console.log('ID validation:', utils.validateId(generatedId));
                
                const testDate = '2026-12-13';
                console.log('Date validation:', utils.validateDate(testDate));
                
                // Test sanitizeSession
                const sanitized = utils.sanitizeSession(sessionData);
                console.log('Sanitized:', sanitized);
                
                // Test validateSession
                console.log('Validate sanitized:', utils.validateSession(sanitized));
                
                // Test storage.add
                const result = storage.add(sessionData);
                console.log('Storage add result:', result);
                console.log('Sessions after add:', storage.getAll());
                
                return { success: result };
            });
            console.log('Debug result:', debugResult);
        }
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(500);

        // Verify session was saved to LocalStorage
        const savedSession = await page.evaluate(() => {
            const data = localStorage.getItem('football_training_sessions');
            return data ? JSON.parse(data) : [];
        });
        const sessionSaved = savedSession.length === 1 &&
            savedSession[0].title === 'Passing Drills' &&
            savedSession[0].category === 'technical' &&
            savedSession[0].duration === 90 &&
            savedSession[0].intensity === 'high';
        assert(sessionSaved, 'Test 8 - Session saved to LocalStorage with correct data');

        // Test 9: Verify session appears in recent sessions
        await page.waitForTimeout(500);
        const recentSessions = await page.$$('.session-item');
        assert(recentSessions.length > 0, `Test 9 - Recent sessions count (${recentSessions.length} > 0)`);

        // Test 10: Go to Sessions page and verify table
        await page.click('[data-page="sessions"]');
        await page.waitForTimeout(500);
        const tableRows = await page.$$('.sessions-table tbody tr');
        assert(tableRows.length > 0, `Test 10 - Sessions table rows (${tableRows.length} > 0)`);

        // Test 11: Test filter
        await page.selectOption('#categoryFilter', 'technical');
        await page.waitForTimeout(300);
        const filteredRows = await page.$$('.sessions-table tbody tr');
        assert(filteredRows.length > 0, `Test 11 - Filtered rows technical (${filteredRows.length} > 0)`);

        // Test 12: Test filter with no results
        await page.selectOption('#categoryFilter', 'tactical');
        await page.waitForTimeout(300);
        const emptyFilteredRows = await page.$$('.sessions-table tbody tr');
        const emptyStateVisible = await page.$eval('#emptySessions', el => el.style.display !== 'none');
        assert(emptyFilteredRows.length === 0 && emptyStateVisible,
            'Test 12 - Empty filter shows empty state');

        // Reset filter
        await page.selectOption('#categoryFilter', '');
        await page.waitForTimeout(300);

        // Test 13: Test theme toggle
        await page.click('#themeToggle');
        await page.waitForTimeout(300);
        const theme = await page.getAttribute('html', 'data-theme');
        assert(theme === 'light', `Test 13 - Theme after toggle (${theme} === 'light')`);

        // Test 14: Test edit session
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
        assert(sessionEdited, 'Test 14 - Session edited in LocalStorage');

        // Test 15: Test delete session
        await page.click('.sessions-table .delete-btn');
        await page.waitForFunction(() => document.getElementById('deleteModal').classList.contains('active'), { timeout: 5000 });

        // Verify delete modal has proper ARIA attributes
        const deleteModal = await page.$('#deleteModal');
        const deleteModalRole = await deleteModal.getAttribute('role');
        const deleteModalAriaModal = await deleteModal.getAttribute('aria-modal');
        const deleteModalAriaHidden = await deleteModal.getAttribute('aria-hidden');
        assert(deleteModalRole === 'dialog' && deleteModalAriaModal === 'true' && deleteModalAriaHidden === 'false',
            'Test 15 - Delete modal has proper ARIA attributes');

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
        assert(sessionDeleted, 'Test 16 - Session deleted from LocalStorage and table');

        // ========================================
        // PERSISTENCE TEST
        // ========================================

        // Test 17: Add a session, reload page, verify persistence
        await page.click('[data-page="dashboard"]');
        await page.waitForTimeout(300);
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });

        await page.waitForTimeout(200);
        const today2 = new Date().toISOString().split('T')[0];
        await page.fill('#sessionDate', today2);
        await page.fill('#sessionTitle', 'Persistence Test Session');
        await page.selectOption('#sessionCategory', 'physical');
        await page.fill('#sessionDuration', '45');
        await page.selectOption('#sessionIntensity', 'moderate');
        await page.fill('#sessionNotes', 'Testing persistence after reload');

        await page.click('#saveBtn');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(500);

        // Reload page
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('.app', { timeout: 10000 });

        // Verify session persists in LocalStorage
        const persistedSession = await page.evaluate(() => {
            const data = localStorage.getItem('football_training_sessions');
            return data ? JSON.parse(data) : [];
        });
        const persistenceWorks = persistedSession.length === 1 &&
            persistedSession[0].title === 'Persistence Test Session' &&
            persistedSession[0].category === 'physical' &&
            persistedSession[0].duration === 45;
        assert(persistenceWorks, 'Test 17 - Session persists after page reload with correct data');

        // Verify UI shows persisted session
        await page.waitForTimeout(500);
        const recentAfterReload = await page.$$('.session-item');
        assert(recentAfterReload.length > 0, 'Test 18 - Recent sessions shows persisted session after reload');

        // ========================================
        // ANALYTICS TESTS
        // ========================================

        // Test 19: Check analytics page renders all 4 charts with content
        await page.click('[data-page="analytics"]');
        await page.waitForTimeout(1000);

        // Verify canvas elements exist
        const canvases = await page.$$('.analytics-card canvas');
        assert(canvases.length === 4, `Test 19 - Analytics canvases count (${canvases.length} === 4)`);

        // Verify charts have content (non-zero pixel data)
        const chartData = await page.evaluate(() => {
            const results = [];
            const canvases = document.querySelectorAll('.analytics-card canvas');
            canvases.forEach((canvas, i) => {
                const ctx = canvas.getContext('2d');
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                // Check if canvas has any non-transparent pixels
                let hasContent = false;
                for (let j = 3; j < imageData.data.length; j += 4) {
                    if (imageData.data[j] > 0) { // alpha channel
                        hasContent = true;
                        break;
                    }
                }
                results.push({ index: i, hasContent, width: canvas.width, height: canvas.height });
            });
            return results;
        });

        let allChartsHaveContent = true;
        chartData.forEach(c => {
            if (!c.hasContent) {
                console.log(`  Chart ${c.index} (${c.width}x${c.height}) appears empty`);
                allChartsHaveContent = false;
            }
        });
        assert(allChartsHaveContent, 'Test 20 - All analytics charts have rendered content (non-empty canvas)');

        // Test 21: Verify chart accessibility attributes
        const chartWrappers = await page.$$('.chart-wrapper[role="img"]');
        assert(chartWrappers.length === 4, `Test 21 - Chart wrappers have role="img" (${chartWrappers.length} === 4)`);

        const chartAriaLabels = await page.$$eval('.chart-wrapper[role="img"]', els =>
            els.map(el => el.getAttribute('aria-label'))
        );
        const allHaveAriaLabel = chartAriaLabels.every(label => label && label.length > 0);
        assert(allHaveAriaLabel, 'Test 22 - All charts have aria-label descriptions');

        // Test 23: Weekly chart on dashboard has accessibility
        await page.click('[data-page="dashboard"]');
        await page.waitForTimeout(500);
        const weeklyChartContainer = await page.$('.chart-container[role="img"]');
        const weeklyChartAriaLabel = await weeklyChartContainer?.getAttribute('aria-label');
        assert(weeklyChartContainer !== null && weeklyChartAriaLabel && weeklyChartAriaLabel.length > 0,
            'Test 23 - Weekly dashboard chart has role="img" and aria-label');

        // ========================================
        // ACCESSIBILITY TESTS
        // ========================================

        // Test 24: Keyboard navigation - Tab through nav items
        await page.keyboard.press('Tab');
        await page.waitForTimeout(100);
        const focusedElement = await page.evaluate(() => document.activeElement.tagName);
        assert(focusedElement !== 'BODY', 'Test 24 - Tab key moves focus from body');

        // Test 25: Escape key closes modal
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 1000 });
        const modalClosed = !await page.$eval('#sessionModal', el => el.classList.contains('active'));
        assert(modalClosed, 'Test 25 - Escape key closes session modal');

        // Test 26: Focus restoration after modal close
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        const saveBtn = await page.$('#saveBtn');
        await saveBtn.focus();
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 1000 });
        // Focus should return to addSessionBtn
        const focusedAfterClose = await page.evaluate(() => document.activeElement.id);
        assert(focusedAfterClose === 'addSessionBtn', `Test 26 - Focus restored to addSessionBtn after modal close (was: ${focusedAfterClose})`);

        // Test 27: Focus trap in modal - Tab from last goes to first, Shift+Tab from first goes to last
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(200);

        // Get all focusable elements in modal (in DOM order)
        const focusableElements = await page.$$('#sessionModalContent button, #sessionModalContent [href], #sessionModalContent input, #sessionModalContent select, #sessionModalContent textarea, #sessionModalContent [tabindex]:not([tabindex="-1"])');
        assert(focusableElements.length > 0, `Test 27a - Modal has focusable elements (${focusableElements.length})`);

        // Determine first and last focusable elements in DOM order
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];
        const firstElementId = await firstElement.getAttribute('id') || await firstElement.evaluate(el => el.tagName);
        const lastElementId = await lastElement.getAttribute('id') || await lastElement.evaluate(el => el.tagName);

        // Focus the first element explicitly
        await firstElement.focus();
        await page.waitForTimeout(100);
        let activeId = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
        assert(activeId === firstElementId, `Test 27b - First element focused initially (active: ${activeId}, expected: ${firstElementId})`);

        // Press Shift+Tab from first element - should wrap to last
        await page.keyboard.press('Shift+Tab');
        await page.waitForTimeout(100);
        activeId = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
        assert(activeId === lastElementId, `Test 27c - Shift+Tab from first wraps to last (active: ${activeId}, expected: ${lastElementId})`);

        // Press Tab from last element - should wrap to first
        await page.keyboard.press('Tab');
        await page.waitForTimeout(100);
        activeId = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
        assert(activeId === firstElementId, `Test 27d - Tab from last wraps to first (active: ${activeId}, expected: ${firstElementId})`);

        // Test 28: Form labels are properly associated
        const labelForDate = await page.$eval('label[for="sessionDate"]', el => el.textContent);
        const labelForCategory = await page.$eval('label[for="sessionCategory"]', el => el.textContent);
        const labelForTitle = await page.$eval('label[for="sessionTitle"]', el => el.textContent);
        assert(labelForDate && labelForCategory && labelForTitle,
            'Test 28 - Form labels properly associated with inputs');

        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);

        // ========================================
        // INVALID INPUT / EDGE CASE TESTS
        // ========================================

        // Test 29: Malformed LocalStorage handling
        await page.evaluate(() => {
            localStorage.setItem('football_training_sessions', 'not-an-array');
        });
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('.app', { timeout: 10000 });
        await page.waitForTimeout(500);
        const afterMalformed = await page.$eval('#storageInfo', el => el.textContent);
        assert(afterMalformed.includes('0 session'), `Test 29 - Malformed LocalStorage handled gracefully ("${afterMalformed}")`);

        // Test 30: Invalid session data in LocalStorage
        await page.evaluate(() => {
            localStorage.setItem('football_training_sessions', JSON.stringify([
                { id: 'valid000000001', date: '2026-12-13', category: 'technical', title: 'Valid', duration: 60, intensity: 'moderate', notes: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
                { id: '', date: 'invalid', category: 'invalid', title: '', duration: -1, intensity: 'invalid', notes: 'bad', createdAt: 'bad', updatedAt: 'bad' },
                null,
                'not-an-object'
            ]));
        });
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('.app', { timeout: 10000 });
        await page.waitForTimeout(500);
        const afterInvalid = await page.$eval('#storageInfo', el => el.textContent);
        assert(afterInvalid.includes('1 session'), `Test 30 - Invalid sessions filtered out, valid one kept ("${afterInvalid}")`);

        // Test 31: Add multiple sessions and verify all appear
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(200);
        const today3 = new Date().toISOString().split('T')[0];
        await page.fill('#sessionDate', today3);
        await page.fill('#sessionTitle', 'Multi Session 1');
        await page.selectOption('#sessionCategory', 'technical');
        await page.fill('#sessionDuration', '30');
        await page.selectOption('#sessionIntensity', 'low');
        await page.click('#saveBtn');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(300);

        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(200);
        await page.fill('#sessionDate', today3);
        await page.fill('#sessionTitle', 'Multi Session 2');
        await page.selectOption('#sessionCategory', 'tactical');
        await page.fill('#sessionDuration', '45');
        await page.selectOption('#sessionIntensity', 'high');
        await page.click('#saveBtn');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(300);

        const multiSessions = await page.evaluate(() => {
            const data = localStorage.getItem('football_training_sessions');
            return data ? JSON.parse(data) : [];
        });
        assert(multiSessions.length === 3, `Test 31 - Multiple sessions stored (${multiSessions.length} === 3)`);

        // Test 32: All sessions appear in history
        await page.click('[data-page="history"]');
        await page.waitForTimeout(500);
        const historyItems = await page.$$('.history-session');
        assert(historyItems.length === 3, `Test 32 - All sessions appear in history (${historyItems.length} === 3)`);

        // Test 33: History sort works - longest duration first
        await page.selectOption('#historySortFilter', 'duration-desc');
        await page.waitForTimeout(500);
        const firstHistoryItem = await page.$eval('.history-session', el => el.textContent);
        // Should be the longest duration session (Valid = 60min from Test 30, then Multi Session 2 = 45min, Multi Session 1 = 30min)
        assert(firstHistoryItem.includes('Valid') || firstHistoryItem.includes('1h 0m') || firstHistoryItem.includes('60m'),
            'Test 33 - History sorted by duration descending (longest first)');

        // Test 34: Form validation prevents empty submit
        await page.click('[data-page="dashboard"]');
        await page.waitForTimeout(300);
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.click('#saveBtn'); // Submit without filling
        await page.waitForTimeout(300);
        const stillOpen = await page.$eval('#sessionModal', el => el.classList.contains('active'));
        assert(stillOpen, 'Test 34 - Form validation prevents empty submit');

        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);

        // Test 35: XSS prevention - HTML in title is stored as-is, escaped only at render time
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(200);
        await page.fill('#sessionDate', today3);
        await page.fill('#sessionTitle', '<script>alert("xss")</script>');
        await page.selectOption('#sessionCategory', 'technical');
        await page.fill('#sessionDuration', '60');
        await page.selectOption('#sessionIntensity', 'moderate');
        await page.click('#saveBtn');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(300);

        const xssSession = await page.evaluate(() => {
            const data = localStorage.getItem('football_training_sessions');
            return data ? JSON.parse(data) : [];
        });
        const lastSession = xssSession[0];
        // Raw HTML should be stored (not escaped in storage)
        const titleRawInStorage = lastSession.title === '<script>alert("xss")</script>';
        assert(titleRawInStorage, 'Test 35 - XSS prevention: HTML stored as-is in LocalStorage (escaped only at render time)');

        // Verify rendered HTML is escaped - find the XSS session row specifically
        await page.click('[data-page="sessions"]');
        await page.waitForTimeout(500);
        
        // Debug: dump all table rows
        const allTitles = await page.evaluate(() => {
            const rows = document.querySelectorAll('.sessions-table tbody tr');
            return Array.from(rows).map(row => {
                const titleCell = row.querySelector('td:nth-child(3)');
                return titleCell ? titleCell.textContent : 'NO TITLE CELL';
            });
        });
        console.log('  All table titles:', JSON.stringify(allTitles));
        
        // Find the row with the XSS title - check innerHTML (not textContent) for escaping
        const renderedTitle = await page.evaluate(() => {
            const rows = document.querySelectorAll('.sessions-table tbody tr');
            for (const row of rows) {
                const titleCell = row.querySelector('td:nth-child(3)');
                if (titleCell && titleCell.textContent.includes('<script>')) {
                    // Check innerHTML for escaped entities
                    return { textContent: titleCell.textContent, innerHTML: titleCell.innerHTML };
                }
            }
            return null;
        });
        const renderedEscaped = renderedTitle !== null && renderedTitle.innerHTML.includes('&lt;script&gt;');
        assert(renderedEscaped, 'Test 36 - XSS prevention: HTML escaped when rendered to DOM (innerHTML contains &lt;script&gt;)');

        // ========================================
        // ADDITIONAL TESTS FOR CHATGPT REVIEW FINDINGS
        // ========================================

        // Test 37: Invalid session ID and impossible date validation
        await page.evaluate(() => {
            localStorage.setItem('football_training_sessions', JSON.stringify([
                { id: 'invalid-id!', date: '2026-12-13', category: 'technical', title: 'Bad ID', duration: 60, intensity: 'moderate', notes: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
                { id: 'valid000000002', date: '2026-02-30', category: 'technical', title: 'Impossible Date', duration: 60, intensity: 'moderate', notes: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
                { id: 'short', date: '2026-12-13', category: 'technical', title: 'Short ID', duration: 60, intensity: 'moderate', notes: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
                { id: 'VALID123', date: '2026-12-13', category: 'technical', title: 'Uppercase ID', duration: 60, intensity: 'moderate', notes: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
            ]));
        });
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('.app', { timeout: 10000 });
        await page.waitForTimeout(500);
        const afterInvalidIds = await page.$eval('#storageInfo', el => el.textContent);
        assert(afterInvalidIds.includes('0 session'), `Test 37a - Invalid IDs and impossible dates rejected ("${afterInvalidIds}")`);

        // Test 37b: Add a session with valid data after invalid reload
        await page.click('#addSessionBtn');
        await page.waitForFunction(() => document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(200);
        const today4 = new Date().toISOString().split('T')[0];
        await page.fill('#sessionDate', today4);
        await page.fill('#sessionTitle', 'Valid After Invalid');
        await page.selectOption('#sessionCategory', 'technical');
        await page.fill('#sessionDuration', '45');
        await page.selectOption('#sessionIntensity', 'moderate');
        await page.click('#saveBtn');
        await page.waitForFunction(() => !document.getElementById('sessionModal').classList.contains('active'), { timeout: 5000 });
        await page.waitForTimeout(300);
        const afterValidAdd = await page.$eval('#storageInfo', el => el.textContent);
        assert(afterValidAdd.includes('1 session'), `Test 37b - Valid session accepted after invalid ("${afterValidAdd}")`);

        // Test 38: Delete confirmation dialog focus trap
        await page.click('[data-page="sessions"]');
        await page.waitForTimeout(300);
        
        // Capture the delete button that will open the modal
        const deleteButtons = await page.$$('.sessions-table .delete-btn');
        const originalDeleteButton = deleteButtons[0];
        const originalButtonId = await originalDeleteButton.getAttribute('data-id');
        console.log('  Original delete button data-id:', originalButtonId);
        
        await originalDeleteButton.click();
        await page.waitForFunction(() => document.getElementById('deleteModal').classList.contains('active'), { timeout: 5000 });
        
        // Wait for app's focus call to complete
        await page.waitForTimeout(300);
        
        // Test focus trap in delete modal
        const deleteFocusableElements = await page.$$('#deleteModal .modal button, #deleteModal .modal [href], #deleteModal .modal input, #deleteModal .modal select, #deleteModal .modal textarea, #deleteModal .modal [tabindex]:not([tabindex="-1"])');
        assert(deleteFocusableElements.length > 0, `Test 38a - Delete modal has focusable elements (${deleteFocusableElements.length})`);

        // The first focusable element in DOM order is deleteCancel
        const firstDeleteElement = deleteFocusableElements[0];
        const lastDeleteElement = deleteFocusableElements[deleteFocusableElements.length - 1];
        const firstDeleteId = await firstDeleteElement.getAttribute('id') || await firstDeleteElement.evaluate(el => el.tagName);
        const lastDeleteId = await lastDeleteElement.getAttribute('id') || await lastDeleteElement.evaluate(el => el.tagName);

        // Focus first element (should be deleteCancel)
        await firstDeleteElement.focus();
        await page.waitForTimeout(100);
        let deleteActiveId = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
        assert(deleteActiveId === firstDeleteId, `Test 38b - First delete element (deleteCancel) focused initially`);

        // Shift+Tab from first should wrap to last (deleteConfirm)
        await page.keyboard.press('Shift+Tab');
        await page.waitForTimeout(100);
        deleteActiveId = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
        assert(deleteActiveId === lastDeleteId, `Test 38c - Shift+Tab from first wraps to last (deleteConfirm) in delete modal`);

        // Tab from last should wrap to first (deleteCancel)
        await page.keyboard.press('Tab');
        await page.waitForTimeout(100);
        deleteActiveId = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
        assert(deleteActiveId === firstDeleteId, `Test 38d - Tab from last wraps to first (deleteCancel) in delete modal`);

        // Test focus restoration after delete modal close
        // Capture the element that should receive focus after modal closes
        const expectedTargetButton = originalDeleteButton;
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.getElementById('deleteModal').classList.contains('active'), { timeout: 1000 });
        
        // Verify focus returned to the exact original delete button
        const focusedAfterDeleteClose = await page.evaluate(() => {
            const active = document.activeElement;
            return { id: active.id, dataId: active.getAttribute('data-id'), tagName: active.tagName };
        });
        console.log('  Focused after delete modal close:', JSON.stringify(focusedAfterDeleteClose));
        console.log('  Expected delete button data-id:', originalButtonId);
        
        // Verify focus returned to the exact original delete button
        const focusRestored = focusedAfterDeleteClose.dataId === originalButtonId;
        assert(focusRestored, `Test 38e - Focus restored to original delete button (data-id: ${focusedAfterDeleteClose.dataId} === ${originalButtonId})`);

        // Test 39: Mobile viewport layout test
        await page.setViewportSize({ width: 375, height: 667 }); // iPhone SE size
        await page.waitForTimeout(500);
        
        // Check mobile menu button is visible
        const mobileMenuVisible = await page.$eval('#mobileMenuBtn', el => {
            const style = window.getComputedStyle(el);
            return style.display !== 'none' && style.visibility !== 'hidden';
        });
        assert(mobileMenuVisible, 'Test 39a - Mobile menu button visible at mobile viewport');

        // Check sidebar is hidden by default on mobile
        const sidebarHidden = await page.$eval('#sidebar', el => {
            return !el.classList.contains('open');
        });
        assert(sidebarHidden, 'Test 39b - Sidebar hidden by default on mobile');

        // Open mobile menu
        await page.click('#mobileMenuBtn');
        await page.waitForTimeout(300);
        const sidebarOpen = await page.$eval('#sidebar', el => el.classList.contains('open'));
        assert(sidebarOpen, 'Test 39c - Sidebar opens on mobile menu click');

        // Close mobile menu via overlay click (use JS to avoid interception)
        await page.evaluate(() => document.getElementById('sidebarOverlay').click());
        await page.waitForTimeout(300);
        const sidebarClosed = await page.$eval('#sidebar', el => !el.classList.contains('open'));
        assert(sidebarClosed, 'Test 39d - Sidebar closes on overlay click');

        // Restore desktop viewport
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.waitForTimeout(300);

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