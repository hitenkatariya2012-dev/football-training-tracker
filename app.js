/**
 * Football Training Tracker - Main Application
 * Vanilla JavaScript with LocalStorage persistence
 */

// ========================================
// Constants & Configuration
// ========================================
const STORAGE_KEY = 'football_training_sessions';
const STORAGE_VERSION = 1;
const CATEGORIES = {
    technical: { label: 'Technical', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.15)', icon: 'technical' },
    tactical: { label: 'Tactical', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.15)', icon: 'tactical' },
    physical: { label: 'Physical', color: '#f97316', bg: 'rgba(249, 115, 22, 0.15)', icon: 'physical' },
    recovery: { label: 'Recovery', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.15)', icon: 'recovery' }
};

const INTENSITY_LEVELS = {
    low: { label: 'Low', color: '#06b6d4' },
    moderate: { label: 'Moderate', color: '#3b82f6' },
    high: { label: 'High', color: '#f59e0b' },
    'very-high': { label: 'Very High', color: '#ef4444' }
};

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const VALID_CATEGORIES = Object.keys(CATEGORIES);
const VALID_INTENSITIES = Object.keys(INTENSITY_LEVELS);

// ========================================
// State Management
// ========================================
let sessions = [];
let currentPage = 'dashboard';
let currentEditingId = null;
let deleteTargetId = null;
let chartPeriod = 'week';
let lastFocusedElement = null;

// ========================================
// DOM Elements Cache
// ========================================
const elements = {
    // Layout
    sidebar: document.getElementById('sidebar'),
    sidebarToggle: document.getElementById('sidebarToggle'),
    sidebarOverlay: document.getElementById('sidebarOverlay'),
    mobileMenuBtn: document.getElementById('mobileMenuBtn'),
    mainContent: document.getElementById('mainContent'),

    // Navigation
    navItems: document.querySelectorAll('.nav-item'),
    pages: document.querySelectorAll('.page'),

    // Top Bar
    pageTitle: document.getElementById('pageTitle'),
    themeToggle: document.getElementById('themeToggle'),
    addSessionBtn: document.getElementById('addSessionBtn'),

    // Dashboard
    statsGrid: document.getElementById('statsGrid'),
    statTotalSessions: document.getElementById('statTotalSessions'),
    statTotalHours: document.getElementById('statTotalHours'),
    statThisWeek: document.getElementById('statThisWeek'),
    statAvgDuration: document.getElementById('statAvgDuration'),
    weeklyChart: document.getElementById('weeklyChart'),
    chartLegend: document.getElementById('chartLegend'),
    chartBtns: document.querySelectorAll('.chart-btn'),
    categoryGrid: document.getElementById('categoryGrid'),
    recentSessionsList: document.getElementById('recentSessionsList'),
    storageInfo: document.getElementById('storageInfo'),

    // Sessions Page
    sessionsTable: document.getElementById('sessionsTable'),
    sessionsTableBody: document.getElementById('sessionsTableBody'),
    emptySessions: document.getElementById('emptySessions'),
    firstSessionBtn: document.getElementById('firstSessionBtn'),
    categoryFilter: document.getElementById('categoryFilter'),
    dateFilter: document.getElementById('dateFilter'),
    clearFilters: document.getElementById('clearFilters'),

    // History Page
    historyTimeline: document.getElementById('historyTimeline'),
    historyCategoryFilter: document.getElementById('historyCategoryFilter'),
    historySortFilter: document.getElementById('historySortFilter'),
    historyStats: document.getElementById('historyStats'),

    // Analytics Page
    trendChart: document.getElementById('trendChart'),
    distributionChart: document.getElementById('distributionChart'),
    intensityChart: document.getElementById('intensityChart'),
    monthlyChart: document.getElementById('monthlyChart'),
    insightsGrid: document.getElementById('insightsGrid'),

    // Modals
    sessionModal: document.getElementById('sessionModal'),
    sessionModalContent: document.getElementById('sessionModalContent'),
    modalTitle: document.getElementById('modalTitle'),
    modalClose: document.getElementById('modalClose'),
    sessionForm: document.getElementById('sessionForm'),
    sessionId: document.getElementById('sessionId'),
    sessionDate: document.getElementById('sessionDate'),
    sessionCategory: document.getElementById('sessionCategory'),
    sessionTitle: document.getElementById('sessionTitle'),
    sessionDuration: document.getElementById('sessionDuration'),
    sessionIntensity: document.getElementById('sessionIntensity'),
    sessionNotes: document.getElementById('sessionNotes'),
    cancelBtn: document.getElementById('cancelBtn'),
    saveBtn: document.getElementById('saveBtn'),

    deleteModal: document.getElementById('deleteModal'),
    deleteCancel: document.getElementById('deleteCancel'),
    deleteConfirm: document.getElementById('deleteConfirm'),

    // Toast
    toastContainer: document.getElementById('toastContainer')
};

// ========================================
// Utility Functions
// ========================================
const utils = {
    // Generate unique ID
    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
    },

    // Format date
    formatDate(dateStr, options = {}) {
        const date = new Date(dateStr + 'T00:00:00');
        const defaultOptions = { weekday: 'short', month: 'short', day: 'numeric', ...options };
        return date.toLocaleDateString('en-US', defaultOptions);
    },

    // Format date for input
    formatDateForInput(dateStr) {
        return dateStr.split('T')[0];
    },

    // Get week start (Monday)
    getWeekStart(date = new Date()) {
        const d = new Date(date);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        d.setDate(diff);
        d.setHours(0, 0, 0, 0);
        return d;
    },

    // Get week end (Sunday)
    getWeekEnd(date = new Date()) {
        const start = this.getWeekStart(date);
        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);
        return end;
    },

    // Check if date is in current week
    isThisWeek(dateStr) {
        const date = new Date(dateStr + 'T00:00:00');
        const weekStart = this.getWeekStart();
        const weekEnd = this.getWeekEnd();
        return date >= weekStart && date <= weekEnd;
    },

    // Get month start
    getMonthStart(date = new Date()) {
        const d = new Date(date);
        d.setDate(1);
        d.setHours(0, 0, 0, 0);
        return d;
    },

    // Get month end
    getMonthEnd(date = new Date()) {
        const d = new Date(date);
        d.setMonth(d.getMonth() + 1);
        d.setDate(0);
        d.setHours(23, 59, 59, 999);
        return d;
    },

    // Debounce
    debounce(fn, delay) {
        let timeoutId;
        return (...args) => {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => fn.apply(this, args), delay);
        };
    },

    // Escape HTML
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },

    // Get category config
    getCategoryConfig(category) {
        return CATEGORIES[category] || CATEGORIES.technical;
    },

    // Get intensity config
    getIntensityConfig(intensity) {
        return INTENSITY_LEVELS[intensity] || INTENSITY_LEVELS.moderate;
    },

    // Sanitize for CSS class usage
    sanitizeClass(value) {
        return String(value).replace(/[^a-zA-Z0-9_-]/g, '');
    },

    // Strict ID validation - matches generateId() format: alphanumeric only
    validateId(id) {
        return typeof id === 'string' && /^[a-z0-9]{10,}$/.test(id);
    },

    // Validate real calendar date (YYYY-MM-DD)
    validateDate(dateStr) {
        if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
        const [year, month, day] = dateStr.split('-').map(Number);
        // Check basic ranges
        if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
        const date = new Date(year, month - 1, day);
        // Check if date is valid and components match (catches impossible dates like 2026-02-30)
        return date instanceof Date && 
               !isNaN(date) && 
               date.getFullYear() === year && 
               date.getMonth() === month - 1 && 
               date.getDate() === day;
    },

    // Validate session object
    validateSession(session) {
        if (!session || typeof session !== 'object') return false;
        if (!utils.validateId(session.id)) return false;
        if (!utils.validateDate(session.date)) return false;
        if (!VALID_CATEGORIES.includes(session.category)) return false;
        if (typeof session.title !== 'string' || !session.title.trim()) return false;
        if (typeof session.duration !== 'number' || session.duration < 1 || session.duration > 1800) return false;
        if (!VALID_INTENSITIES.includes(session.intensity)) return false;
        if (typeof session.notes !== 'string') return false;
        if (typeof session.createdAt !== 'string' || !Date.parse(session.createdAt)) return false;
        if (typeof session.updatedAt !== 'string' || !Date.parse(session.updatedAt)) return false;
        return true;
    },

    // Validate and sanitize session data (store original text, escape only at render time)
    sanitizeSession(session) {
        return {
            id: utils.validateId(session.id) ? session.id : utils.generateId(),
            date: utils.validateDate(session.date) ? session.date : new Date().toISOString().split('T')[0],
            category: VALID_CATEGORIES.includes(session.category) ? session.category : 'technical',
            title: String(session.title || '').trim().slice(0, 100),
            duration: Math.max(1, Math.min(1800, Number(session.duration) || 60)),
            intensity: VALID_INTENSITIES.includes(session.intensity) ? session.intensity : 'moderate',
            notes: String(session.notes || '').trim().slice(0, 1000),
            createdAt: (session.createdAt && Date.parse(session.createdAt)) ? session.createdAt : new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
    }
};

// ========================================
// LocalStorage Service
// ========================================
const storage = {
    load() {
        try {
            const data = localStorage.getItem(STORAGE_KEY);
            if (!data) {
                sessions = [];
                this.updateStorageInfo();
                return;
            }

            let parsed;
            try {
                parsed = JSON.parse(data);
            } catch (parseError) {
                // Invalid JSON - reset silently (expected recovery scenario)
                sessions = [];
                this.save();
                this.updateStorageInfo();
                return;
            }

            // Validate parsed data is an array
            if (!Array.isArray(parsed)) {
                console.warn('LocalStorage data is not an array, resetting');
                sessions = [];
                this.save();
                this.updateStorageInfo();
                return;
            }

            // Validate and sanitize each session
            const validSessions = [];
            for (const session of parsed) {
                if (utils.validateSession(session)) {
                    validSessions.push(utils.sanitizeSession(session));
                } else {
                    console.warn('Invalid session skipped:', session);
                }
            }

            sessions = validSessions;
            sessions.sort((a, b) => new Date(b.date) - new Date(a.date));
        } catch (e) {
            console.error('Failed to load sessions:', e);
            sessions = [];
        }
        this.updateStorageInfo();
    },

    save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
            this.updateStorageInfo();
            return true;
        } catch (e) {
            console.error('Failed to save sessions:', e);
            toast.error('Failed to save data');
            return false;
        }
    },

    updateStorageInfo() {
        const count = sessions.length;
        elements.storageInfo.textContent = `${count} session${count !== 1 ? 's' : ''} saved`;
    },

    add(session) {
        const sanitized = utils.sanitizeSession(session);
        if (!utils.validateSession(sanitized)) {
            console.error('Invalid session data, not added');
            return false;
        }
        sessions.unshift(sanitized);
        return this.save();
    },

    update(id, updates) {
        const index = sessions.findIndex(s => s.id === id);
        if (index === -1) return false;

        const updated = { ...sessions[index], ...updates, updatedAt: new Date().toISOString() };
        const sanitized = utils.sanitizeSession(updated);

        if (!utils.validateSession(sanitized)) {
            console.error('Invalid session update, rejected');
            return false;
        }

        sessions[index] = sanitized;
        return this.save();
    },

    delete(id) {
        const index = sessions.findIndex(s => s.id === id);
        if (index === -1) return false;
        sessions.splice(index, 1);
        return this.save();
    },

    getAll() {
        return [...sessions];
    },

    getById(id) {
        return sessions.find(s => s.id === id);
    }
};

// ========================================
// Chart Rendering (Canvas-based)
// ========================================
const charts = {
    // Weekly bar chart
    renderWeeklyChart(ctx, width, height, data) {
        const padding = { top: 20, right: 20, bottom: 40, left: 50 };
        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;

        ctx.clearRect(0, 0, width, height);

        const maxValue = Math.max(...Object.values(data).map(d => d.total), 1);
        const maxHours = Math.max(...Object.values(data).map(d => d.hours), 1);

        // Draw grid lines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 5; i++) {
            const y = padding.top + (chartHeight / 5) * i;
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(padding.left + chartWidth, y);
            ctx.stroke();

            const value = Math.round(maxHours * (1 - i / 5));
            ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
            ctx.font = '11px var(--font-mono)';
            ctx.textAlign = 'right';
            ctx.fillText(value + 'h', padding.left - 10, y + 4);
        }

        // Draw bars
        const dayKeys = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const barWidth = (chartWidth / dayKeys.length) * 0.6;
        const barSpacing = chartWidth / dayKeys.length;

        dayKeys.forEach((day, i) => {
            const dayData = data[day] || { hours: 0, categories: {} };
            const x = padding.left + i * barSpacing + (barSpacing - barWidth) / 2;
            const barHeight = (dayData.hours / maxHours) * chartHeight;
            const y = padding.top + chartHeight - barHeight;

            // Draw stacked bars for categories
            let currentY = y;
            const categoryOrder = ['technical', 'tactical', 'physical', 'recovery'];

            categoryOrder.forEach(cat => {
                const catHours = dayData.categories[cat] || 0;
                if (catHours > 0) {
                    const catHeight = (catHours / maxHours) * chartHeight;
                    const config = utils.getCategoryConfig(cat);

                    ctx.fillStyle = config.color;
                    ctx.beginPath();
                    ctx.roundRect(x, currentY, barWidth, catHeight, 4);
                    ctx.fill();

                    currentY += catHeight;
                }
            });

            // Day label
            ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
            ctx.font = '12px var(--font-sans)';
            ctx.textAlign = 'center';
            ctx.fillText(day, x + barWidth / 2, height - padding.bottom + 20);
        });

        // Draw legend
        this.drawLegend(ctx, width, height, padding);
    },

    drawLegend(ctx, width, height, padding) {
        const categories = ['technical', 'tactical', 'physical', 'recovery'];
        const legendY = height - padding.bottom + 40;
        let legendX = padding.left;

        categories.forEach(cat => {
            const config = utils.getCategoryConfig(cat);
            ctx.fillStyle = config.color;
            ctx.beginPath();
            ctx.roundRect(legendX, legendY, 12, 12, 3);
            ctx.fill();

            ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
            ctx.font = '11px var(--font-sans)';
            ctx.textAlign = 'left';
            ctx.fillText(config.label, legendX + 18, legendY + 9);

            legendX += ctx.measureText(config.label).width + 30;
        });
    },

    // Trend line chart
    renderTrendChart(ctx, width, height, weeklyData) {
        const padding = { top: 20, right: 20, bottom: 40, left: 50 };
        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;

        ctx.clearRect(0, 0, width, height);

        const weeks = Object.keys(weeklyData).slice(-8);
        if (weeks.length === 0) return;

        const values = weeks.map(w => weeklyData[w].hours);
        const maxValue = Math.max(...values, 1);

        // Grid
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const y = padding.top + (chartHeight / 4) * i;
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(padding.left + chartWidth, y);
            ctx.stroke();
        }

        // Line
        ctx.strokeStyle = '#00d47e';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();

        weeks.forEach((week, i) => {
            const x = padding.left + (i / (weeks.length - 1)) * chartWidth;
            const y = padding.top + chartHeight - (values[i] / maxValue) * chartHeight;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // Area fill
        const gradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartHeight);
        gradient.addColorStop(0, 'rgba(0, 212, 126, 0.2)');
        gradient.addColorStop(1, 'rgba(0, 212, 126, 0)');

        ctx.fillStyle = gradient;
        ctx.lineTo(padding.left + chartWidth, padding.top + chartHeight);
        ctx.lineTo(padding.left, padding.top + chartHeight);
        ctx.closePath();
        ctx.fill();

        // Points
        weeks.forEach((week, i) => {
            const x = padding.left + (i / (weeks.length - 1)) * chartWidth;
            const y = padding.top + chartHeight - (values[i] / maxValue) * chartHeight;
            ctx.fillStyle = '#00d47e';
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#0a0f14';
            ctx.beginPath();
            ctx.arc(x, y, 2, 0, Math.PI * 2);
            ctx.fill();
        });

        // Labels
        ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
        ctx.font = '11px var(--font-sans)';
        ctx.textAlign = 'center';
        weeks.forEach((week, i) => {
            const x = padding.left + (i / (weeks.length - 1)) * chartWidth;
            ctx.fillText(week, x, height - padding.bottom + 20);
        });
    },

    // Distribution doughnut chart
    renderDistributionChart(ctx, width, height, categoryData) {
        const centerX = width / 2;
        const centerY = height / 2;
        const radius = Math.min(width, height) / 2 - 30;
        const innerRadius = radius * 0.6;

        ctx.clearRect(0, 0, width, height);

        const total = Object.values(categoryData).reduce((a, b) => a + b, 0);
        if (total === 0) return;

        let currentAngle = -Math.PI / 2;
        const categories = ['technical', 'tactical', 'physical', 'recovery'];

        categories.forEach(cat => {
            const value = categoryData[cat] || 0;
            if (value === 0) return;

            const sliceAngle = (value / total) * Math.PI * 2;
            const config = utils.getCategoryConfig(cat);

            ctx.fillStyle = config.color;
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, currentAngle, currentAngle + sliceAngle);
            ctx.arc(centerX, centerY, innerRadius, currentAngle + sliceAngle, currentAngle, true);
            ctx.closePath();
            ctx.fill();

            currentAngle += sliceAngle;
        });

        // Center text
        ctx.fillStyle = 'var(--text-primary)';
        ctx.font = 'bold 24px var(--font-mono)';
        ctx.textAlign = 'center';
        ctx.fillText(total + 'h', centerX, centerY + 8);

        ctx.fillStyle = 'var(--text-muted)';
        ctx.font = '12px var(--font-sans)';
        ctx.fillText('Total Hours', centerX, centerY + 30);
    },

    // Intensity distribution
    renderIntensityChart(ctx, width, height, intensityData) {
        const padding = { top: 20, right: 20, bottom: 40, left: 80 };
        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;

        ctx.clearRect(0, 0, width, height);

        const intensities = ['low', 'moderate', 'high', 'very-high'];
        const maxValue = Math.max(...intensities.map(i => intensityData[i] || 0), 1);

        intensities.forEach((intensity, i) => {
            const value = intensityData[intensity] || 0;
            const barHeight = (value / maxValue) * chartHeight;
            const x = padding.left + i * (chartWidth / intensities.length) + 20;
            const barWidth = (chartWidth / intensities.length) - 40;
            const y = padding.top + chartHeight - barHeight;

            const config = utils.getIntensityConfig(intensity);
            ctx.fillStyle = config.color;
            ctx.beginPath();
            ctx.roundRect(x, y, barWidth, barHeight, 6);
            ctx.fill();

            // Value label
            ctx.fillStyle = 'var(--text-primary)';
            ctx.font = 'bold 14px var(--font-mono)';
            ctx.textAlign = 'center';
            ctx.fillText(value, x + barWidth / 2, y - 8);

            // Intensity label
            ctx.fillStyle = 'var(--text-muted)';
            ctx.font = '11px var(--font-sans)';
            ctx.fillText(config.label, x + barWidth / 2, height - padding.bottom + 20);
        });
    },

    // Monthly comparison
    renderMonthlyChart(ctx, width, height, monthlyData) {
        const padding = { top: 20, right: 20, bottom: 40, left: 50 };
        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;

        ctx.clearRect(0, 0, width, height);

        const months = Object.keys(monthlyData).slice(-6);
        if (months.length === 0) return;

        const maxValue = Math.max(...months.map(m => monthlyData[m].hours), 1);
        const barWidth = (chartWidth / months.length) * 0.7;

        months.forEach((month, i) => {
            const value = monthlyData[month].hours;
            const x = padding.left + i * (chartWidth / months.length) + (chartWidth / months.length - barWidth) / 2;
            const barHeight = (value / maxValue) * chartHeight;
            const y = padding.top + chartHeight - barHeight;

            // Gradient
            const gradient = ctx.createLinearGradient(0, y, 0, y + barHeight);
            gradient.addColorStop(0, '#00d47e');
            gradient.addColorStop(1, '#00a360');

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.roundRect(x, y, barWidth, barHeight, 6);
            ctx.fill();

            // Value
            ctx.fillStyle = 'var(--text-primary)';
            ctx.font = 'bold 12px var(--font-mono)';
            ctx.textAlign = 'center';
            ctx.fillText(value + 'h', x + barWidth / 2, y - 8);

            // Month label
            ctx.fillStyle = 'var(--text-muted)';
            ctx.font = '11px var(--font-sans)';
            ctx.fillText(month, x + barWidth / 2, height - padding.bottom + 20);
        });
    }
};

// ========================================
// Data Computation
// ========================================
const analytics = {
    // Get weekly data for chart
    getWeeklyData() {
        const weekStart = utils.getWeekStart();
        const data = {};

        DAYS.forEach((day, i) => {
            const date = new Date(weekStart);
            date.setDate(weekStart.getDate() + i);
            const dateStr = date.toISOString().split('T')[0];

            data[day] = { hours: 0, categories: {} };
        });

        sessions.forEach(session => {
            const sessionDate = new Date(session.date + 'T00:00:00');
            const weekStartDate = utils.getWeekStart();
            const weekEndDate = utils.getWeekEnd();

            if (sessionDate >= weekStartDate && sessionDate <= weekEndDate) {
                const dayName = DAYS[sessionDate.getDay() === 0 ? 6 : sessionDate.getDay() - 1];
                if (data[dayName]) {
                    data[dayName].hours += session.duration / 60;
                    data[dayName].categories[session.category] = (data[dayName].categories[session.category] || 0) + session.duration / 60;
                }
            }
        });

        return data;
    },

    // Get monthly data
    getMonthlyData() {
        const data = {};
        const now = new Date();

        for (let i = 5; i >= 0; i--) {
            const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            data[key] = { hours: 0, sessions: 0 };
        }

        sessions.forEach(session => {
            const sessionDate = new Date(session.date + 'T00:00:00');
            const key = sessionDate.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            if (data[key]) {
                data[key].hours += session.duration / 60;
                data[key].sessions += 1;
            }
        });

        return data;
    },

    // Get weekly trend (last 8 weeks)
    getWeeklyTrend() {
        const data = {};
        const now = new Date();

        for (let i = 7; i >= 0; i--) {
            const weekStart = new Date(now);
            weekStart.setDate(now.getDate() - (now.getDay() === 0 ? 6 : now.getDay() - 1) - i * 7);
            weekStart.setHours(0, 0, 0, 0);

            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);
            weekEnd.setHours(23, 59, 59, 999);

            const key = `W${String(i + 1).padStart(2, '0')}`;
            data[key] = { hours: 0, sessions: 0 };
        }

        sessions.forEach(session => {
            const sessionDate = new Date(session.date + 'T00:00:00');
            const weekNum = Math.floor((now - sessionDate) / (7 * 24 * 60 * 60 * 1000));
            if (weekNum >= 0 && weekNum < 8) {
                const key = `W${String(8 - weekNum).padStart(2, '0')}`;
                if (data[key]) {
                    data[key].hours += session.duration / 60;
                    data[key].sessions += 1;
                }
            }
        });

        return data;
    },

    // Get category totals
    getCategoryTotals() {
        const totals = { technical: 0, tactical: 0, physical: 0, recovery: 0 };
        sessions.forEach(s => {
            if (totals[s.category] !== undefined) {
                totals[s.category] += s.duration / 60;
            }
        });
        return totals;
    },

    // Get intensity totals
    getIntensityTotals() {
        const totals = { low: 0, moderate: 0, high: 0, 'very-high': 0 };
        sessions.forEach(s => {
            if (totals[s.intensity] !== undefined) {
                totals[s.intensity] += 1;
            }
        });
        return totals;
    },

    // Dashboard stats
    getDashboardStats() {
        const totalSessions = sessions.length;
        const totalHours = sessions.reduce((sum, s) => sum + s.duration / 60, 0);
        const thisWeekSessions = sessions.filter(s => utils.isThisWeek(s.date)).length;
        const avgDuration = totalSessions > 0 ? Math.round(totalHours * 60 / totalSessions) : 0;

        return { totalSessions, totalHours, thisWeekSessions, avgDuration };
    },

    // Generate insights
    generateInsights() {
        const insights = [];
        const categoryTotals = this.getCategoryTotals();
        const totalHours = Object.values(categoryTotals).reduce((a, b) => a + b, 0);

        if (totalHours === 0) {
            insights.push({
                title: 'Welcome to Football Tracker!',
                text: 'Add your first training session to start tracking your progress and get personalized insights.',
                icon: 'welcome'
            });
            return insights;
        }

        // Most trained category
        const topCategory = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])[0];
        if (topCategory[1] > 0) {
            const config = utils.getCategoryConfig(topCategory[0]);
            const pct = Math.round((topCategory[1] / totalHours) * 100);
            insights.push({
                title: `${config.label} Focus`,
                text: `You've spent ${pct}% of your training time on ${config.label.toLowerCase()}. Consider balancing with other categories.`,
                icon: 'category'
            });
        }

        // Weekly consistency
        const weeklyData = this.getWeeklyData();
        const activeDays = Object.values(weeklyData).filter(d => d.hours > 0).length;
        if (activeDays > 0) {
            insights.push({
                title: 'Weekly Consistency',
                text: `You trained on ${activeDays} day${activeDays !== 1 ? 's' : ''} this week. ${activeDays >= 4 ? 'Great consistency!' : 'Try to add 1-2 more sessions.'}`,
                icon: 'calendar'
            });
        }

        // Total hours milestone
        if (totalHours >= 100) {
            insights.push({
                title: 'Century Club! 💯',
                text: `You've logged over ${Math.floor(totalHours)} hours of training. Incredible dedication!`,
                icon: 'trophy'
            });
        } else if (totalHours >= 50) {
            insights.push({
                title: 'Half Century! 🎯',
                text: `${Math.floor(totalHours)} hours logged. Keep pushing toward 100!`,
                icon: 'target'
            });
        }

        // Recovery balance
        const recoveryPct = totalHours > 0 ? (categoryTotals.recovery / totalHours) * 100 : 0;
        if (recoveryPct < 15 && totalHours > 10) {
            insights.push({
                title: 'Recovery Balance',
                text: `Only ${recoveryPct.toFixed(0)}% of your time is recovery. Consider adding more recovery sessions to prevent burnout.`,
                icon: 'recovery'
            });
        }

        // Streak
        const streak = this.calculateStreak();
        if (streak > 0) {
            insights.push({
                title: `${streak} Week Streak! 🔥`,
                text: `You've trained consistently for ${streak} week${streak !== 1 ? 's' : ''}. Keep the momentum!`,
                icon: 'fire'
            });
        }

        return insights.slice(0, 4);
    },

    calculateStreak() {
        let streak = 0;
        const now = new Date();
        let checkDate = utils.getWeekStart(now);

        while (true) {
            const weekEnd = utils.getWeekEnd(checkDate);
            const hasSession = sessions.some(s => {
                const d = new Date(s.date + 'T00:00:00');
                return d >= checkDate && d <= weekEnd;
            });

            if (hasSession) {
                streak++;
                checkDate.setDate(checkDate.getDate() - 7);
            } else {
                break;
            }
        }

        return streak;
    }
};

// ========================================
// UI Rendering
// ========================================
const ui = {
    // Render dashboard
    renderDashboard() {
        const stats = analytics.getDashboardStats();
        elements.statTotalSessions.textContent = stats.totalSessions;
        elements.statTotalHours.textContent = stats.totalHours.toFixed(1) + 'h';
        elements.statThisWeek.textContent = stats.thisWeekSessions;
        elements.statAvgDuration.textContent = stats.avgDuration + 'min';

        // Weekly chart
        this.renderWeeklyChart();

        // Category breakdown
        this.renderCategoryBreakdown();

        // Recent sessions
        this.renderRecentSessions();
    },

    renderWeeklyChart() {
        const ctx = elements.weeklyChart.getContext('2d');
        const width = elements.weeklyChart.width;
        const height = elements.weeklyChart.height;
        const data = analytics.getWeeklyData();
        charts.renderWeeklyChart(ctx, width, height, data);
    },

    renderCategoryBreakdown() {
        const totals = analytics.getCategoryTotals();
        const totalHours = Object.values(totals).reduce((a, b) => a + b, 0);

        elements.categoryGrid.innerHTML = Object.entries(CATEGORIES).map(([key, config]) => {
            const hours = totals[key] || 0;
            const pct = totalHours > 0 ? (hours / totalHours) * 100 : 0;
            const sessionCount = sessions.filter(s => s.category === key).length;

            return `
                <div class="category-card ${key}">
                    <div class="category-header">
                        <div class="category-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                ${this.getCategoryIcon(key)}
                            </svg>
                        </div>
                        <span class="category-name">${config.label}</span>
                    </div>
                    <div class="category-stats">
                        <div class="category-stat">
                            <span class="category-stat-label">Hours</span>
                            <span class="category-stat-value">${hours.toFixed(1)}h</span>
                        </div>
                        <div class="category-stat">
                            <span class="category-stat-label">Sessions</span>
                            <span class="category-stat-value">${sessionCount}</span>
                        </div>
                        <div class="category-stat">
                            <span class="category-stat-label">Average</span>
                            <span class="category-stat-value">${sessionCount > 0 ? (hours * 60 / sessionCount).toFixed(0) : 0}min</span>
                        </div>
                    </div>
                    <div class="category-progress">
                        <div class="category-progress-bar" style="width: ${pct}%"></div>
                    </div>
                </div>
            `;
        }).join('');
    },

    getCategoryIcon(category) {
        const icons = {
            technical: '<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>',
            tactical: '<circle cx="12" cy="12" r="3"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>',
            physical: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
            recovery: '<path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7"/><path d="M7 2v20"/><path d="M15 7v15"/><path d="M21 7v15"/>'
        };
        return icons[category] || icons.technical;
    },

    renderRecentSessions() {
        const recent = sessions.slice(0, 5);
        if (recent.length === 0) {
            elements.recentSessionsList.innerHTML = `
                <div class="empty-state" style="padding: 2rem; background: transparent;">
                    <p style="color: var(--text-muted);">No sessions yet. Add your first session!</p>
                </div>
            `;
            return;
        }

        elements.recentSessionsList.innerHTML = recent.map(session => `
            <div class="session-item ${utils.sanitizeClass(session.category)}" data-id="${utils.escapeHtml(session.id)}">
                <div class="session-item-category"></div>
                <div class="session-item-info">
                    <div class="session-item-title">${utils.escapeHtml(session.title)}</div>
                    <div class="session-item-meta">
                        <span class="session-item-date">${utils.formatDate(session.date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                        <span class="session-item-duration">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="14" height="14"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                            ${Math.floor(session.duration / 60)}h ${session.duration % 60}m
                        </span>
                        <span class="session-item-intensity">${utils.getIntensityConfig(session.intensity).label}</span>
                    </div>
                </div>
                <div class="session-item-actions">
                    <button class="btn-icon-sm edit-btn" data-id="${utils.escapeHtml(session.id)}" aria-label="Edit session">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                    </button>
                    <button class="btn-icon-sm delete delete-btn" data-id="${utils.escapeHtml(session.id)}" aria-label="Delete session">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                </div>
            </div>
        `).join('');
    },

    // Render sessions table
    renderSessionsTable() {
        const categoryFilter = elements.categoryFilter.value;
        const dateFilter = elements.dateFilter.value;

        let filtered = sessions;
        if (categoryFilter) filtered = filtered.filter(s => s.category === categoryFilter);
        if (dateFilter) filtered = filtered.filter(s => s.date === dateFilter);

        if (filtered.length === 0) {
            elements.sessionsTableBody.innerHTML = '';
            elements.sessionsTable.style.display = 'none';
            elements.emptySessions.style.display = 'flex';
            return;
        }

        elements.sessionsTable.style.display = 'table';
        elements.emptySessions.style.display = 'none';

        elements.sessionsTableBody.innerHTML = filtered.map(session => `
            <tr data-id="${utils.escapeHtml(session.id)}">
                <td>${utils.formatDate(session.date)}</td>
                <td><span class="session-category-badge ${utils.sanitizeClass(session.category)}">${utils.getCategoryConfig(session.category).label}</span></td>
                <td>${utils.escapeHtml(session.title)}</td>
                <td><span style="font-family: var(--font-mono);">${Math.floor(session.duration / 60)}h ${session.duration % 60}m</span></td>
                <td><span class="intensity-badge ${utils.sanitizeClass(session.intensity)}">${utils.getIntensityConfig(session.intensity).label}</span></td>
                <td>
                    <div class="table-actions">
                        <button class="btn-icon-sm edit-btn" data-id="${utils.escapeHtml(session.id)}" aria-label="Edit">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button class="btn-icon-sm delete delete-btn" data-id="${utils.escapeHtml(session.id)}" aria-label="Delete">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');
    },

    // Render history timeline
    renderHistory() {
        const categoryFilter = elements.historyCategoryFilter.value;
        const sortFilter = elements.historySortFilter.value;

        let filtered = sessions;
        if (categoryFilter) filtered = filtered.filter(s => s.category === categoryFilter);

        // Sort
        switch (sortFilter) {
            case 'date-asc':
                filtered.sort((a, b) => new Date(a.date) - new Date(b.date));
                break;
            case 'duration-desc':
                filtered.sort((a, b) => b.duration - a.duration);
                break;
            case 'duration-asc':
                filtered.sort((a, b) => a.duration - b.duration);
                break;
            default: // date-desc
                filtered.sort((a, b) => new Date(b.date) - new Date(a.date));
        }

        // Update stats
        const totalHours = filtered.reduce((sum, s) => sum + s.duration / 60, 0);
        const categories = {};
        filtered.forEach(s => {
            categories[s.category] = (categories[s.category] || 0) + 1;
        });
        const topCategory = Object.entries(categories).sort((a, b) => b[1] - a[1])[0];

        elements.historyStats.innerHTML = `
            <span>${filtered.length} sessions</span>
            <span>${totalHours.toFixed(1)}h total</span>
            ${topCategory ? `<span>Top: ${utils.getCategoryConfig(topCategory[0]).label} (${topCategory[1]})</span>` : ''}
        `;

        if (filtered.length === 0) {
            elements.historyTimeline.innerHTML = `
                <div class="empty-state" style="padding: 3rem; background: var(--bg-card); border: 1px solid var(--border-primary); border-radius: var(--radius-xl);">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    <p>No sessions found</p>
                    <p style="font-size: 0.875rem; margin-top: 0.5rem;">Adjust your filters or add sessions</p>
                </div>
            `;
            return;
        }

        // Group by month
        const grouped = {};
        filtered.forEach(session => {
            const date = new Date(session.date + 'T00:00:00');
            const key = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            if (!grouped[key]) grouped[key] = [];
            grouped[key].push(session);
        });

        elements.historyTimeline.innerHTML = Object.entries(grouped).map(([month, monthSessions]) => `
            <div class="history-month">
                <div class="history-month-header">${month} (${monthSessions.length} sessions)</div>
                <div class="history-sessions">
                    ${monthSessions.map(session => `
                        <div class="history-session ${utils.sanitizeClass(session.category)}" data-id="${utils.escapeHtml(session.id)}">
                            <span class="history-session-date">${utils.formatDate(session.date, { day: 'numeric' })}</span>
                            <div class="history-session-category"></div>
                            <div class="history-session-info">
                                <div class="history-session-title">${utils.escapeHtml(session.title)}</div>
                                <div class="history-session-meta">
                                    <span>${Math.floor(session.duration / 60)}h ${session.duration % 60}m</span>
                                    <span class="intensity-badge ${utils.sanitizeClass(session.intensity)}" style="padding: 0.125rem 0.5rem; font-size: 0.6875rem;">${utils.getIntensityConfig(session.intensity).label}</span>
                                    ${session.notes ? `<span style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${utils.escapeHtml(session.notes)}</span>` : ''}
                                </div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `).join('');
    },

    // Render analytics
    renderAnalytics() {
        // Trend chart
        const trendCtx = elements.trendChart.getContext('2d');
        charts.renderTrendChart(trendCtx, elements.trendChart.width, elements.trendChart.height, analytics.getWeeklyTrend());

        // Distribution chart
        const distCtx = elements.distributionChart.getContext('2d');
        charts.renderDistributionChart(distCtx, elements.distributionChart.width, elements.distributionChart.height, analytics.getCategoryTotals());

        // Intensity chart
        const intCtx = elements.intensityChart.getContext('2d');
        charts.renderIntensityChart(intCtx, elements.intensityChart.width, elements.intensityChart.height, analytics.getIntensityTotals());

        // Monthly chart
        const monthCtx = elements.monthlyChart.getContext('2d');
        charts.renderMonthlyChart(monthCtx, elements.monthlyChart.width, elements.monthlyChart.height, analytics.getMonthlyData());

        // Insights
        this.renderInsights();
    },

    renderInsights() {
        const insights = analytics.generateInsights();
        const icons = {
            welcome: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
            category: '<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>',
            calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
            trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H15a2.5 2.5 0 0 1 0 5H13"/><path d="M18 9h2.5a2.5 2.5 0 0 0 0-5H21"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M18 19H6"/>',
            target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
            recovery: '<path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7"/><path d="M7 2v20"/><path d="M15 7v15"/><path d="M21 7v15"/>',
            fire: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2.5-1-3.5"/><path d="M15 12a2.5 2.5 0 0 1 2.5 2.5c0 1.38.5 2.5 1 3.5"/>'
        };

        elements.insightsGrid.innerHTML = insights.map(insight => `
            <div class="insight-card">
                <div class="insight-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        ${icons[insight.icon] || icons.welcome}
                    </svg>
                </div>
                <div class="insight-content">
                    <div class="insight-title">${utils.escapeHtml(insight.title)}</div>
                    <div class="insight-text">${utils.escapeHtml(insight.text)}</div>
                </div>
            </div>
        `).join('');
    },

    // Render all charts (for resize/theme change)
    renderAllCharts() {
        if (currentPage === 'dashboard') this.renderWeeklyChart();
        if (currentPage === 'analytics') this.renderAnalytics();
    },

    // Show page
    showPage(pageName) {
        currentPage = pageName;

        // Update nav
        elements.navItems.forEach(item => {
            const isActive = item.dataset.page === pageName;
            item.classList.toggle('active', isActive);
            item.setAttribute('aria-current', isActive ? 'page' : 'false');
        });

        // Update pages
        elements.pages.forEach(page => {
            page.classList.toggle('active', page.id === `${pageName}Page`);
        });

        // Update title
        const titles = {
            dashboard: 'Dashboard',
            sessions: 'Training Sessions',
            history: 'Training History',
            analytics: 'Analytics'
        };
        elements.pageTitle.textContent = titles[pageName] || 'Dashboard';

        // Render page content
        switch (pageName) {
            case 'dashboard':
                this.renderDashboard();
                break;
            case 'sessions':
                this.renderSessionsTable();
                break;
            case 'history':
                this.renderHistory();
                break;
            case 'analytics':
                this.renderAnalytics();
                break;
        }

        // Close mobile sidebar
        elements.sidebar.classList.remove('open');
        elements.sidebarOverlay.classList.remove('active');
    },

    // Modal management
    openModal(editSession = null) {
        lastFocusedElement = document.activeElement;
        currentEditingId = editSession?.id || null;

        if (editSession) {
            elements.modalTitle.textContent = 'Edit Training Session';
            elements.sessionId.value = editSession.id;
            elements.sessionDate.value = editSession.date;
            elements.sessionCategory.value = editSession.category;
            elements.sessionTitle.value = editSession.title;
            elements.sessionDuration.value = editSession.duration;
            elements.sessionIntensity.value = editSession.intensity;
            elements.sessionNotes.value = editSession.notes || '';
            elements.saveBtn.textContent = 'Update Session';
        } else {
            elements.modalTitle.textContent = 'Add Training Session';
            elements.sessionForm.reset();
            elements.sessionId.value = '';
            elements.sessionDate.value = new Date().toISOString().split('T')[0];
            elements.sessionIntensity.value = 'moderate';
            elements.saveBtn.textContent = 'Save Session';
        }

        elements.sessionModal.classList.add('active');
        elements.sessionModal.setAttribute('aria-hidden', 'false');
        elements.sessionModalContent.setAttribute('role', 'dialog');
        elements.sessionModalContent.setAttribute('aria-modal', 'true');
        elements.sessionModalContent.setAttribute('aria-labelledby', 'modalTitle');
        document.body.style.overflow = 'hidden';

        // Focus management - focus first focusable element
        setTimeout(() => {
            elements.sessionDate.focus();
            this.trapFocus(elements.sessionModalContent);
        }, 0);
    },

    closeModal() {
        elements.sessionModal.classList.remove('active');
        elements.sessionModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        currentEditingId = null;

        // Remove focus trap listener
        this.removeFocusTrap(elements.sessionModalContent);

        // Restore focus to triggering element
        if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
            lastFocusedElement.focus();
        }
    },

    trapFocus(modal) {
        const focusableElements = modal.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        // Store handler on modal for later removal
        modal._focusTrapHandler = function handleTab(e) {
            if (e.key !== 'Tab') return;

            if (e.shiftKey) {
                if (document.activeElement === firstElement) {
                    e.preventDefault();
                    lastElement.focus();
                }
            } else {
                if (document.activeElement === lastElement) {
                    e.preventDefault();
                    firstElement.focus();
                }
            }
        };

        modal.addEventListener('keydown', modal._focusTrapHandler);
    },

    removeFocusTrap(modal) {
        if (modal._focusTrapHandler) {
            modal.removeEventListener('keydown', modal._focusTrapHandler);
            delete modal._focusTrapHandler;
        }
    },

    openDeleteModal(id) {
        lastFocusedElement = document.activeElement;
        deleteTargetId = id;
        elements.deleteModal.classList.add('active');
        elements.deleteModal.setAttribute('aria-hidden', 'false');
        elements.deleteModal.querySelector('.modal').setAttribute('role', 'dialog');
        elements.deleteModal.querySelector('.modal').setAttribute('aria-modal', 'true');
        elements.deleteModal.querySelector('.modal').setAttribute('aria-labelledby', 'deleteModalTitle');
        document.body.style.overflow = 'hidden';

        setTimeout(() => {
            elements.deleteConfirm.focus();
            this.trapFocus(elements.deleteModal.querySelector('.modal'));
        }, 0);
    },

    closeDeleteModal() {
        elements.deleteModal.classList.remove('active');
        elements.deleteModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        deleteTargetId = null;

        // Remove focus trap listener
        this.removeFocusTrap(elements.deleteModal.querySelector('.modal'));

        if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
            lastFocusedElement.focus();
        }
    },

    // Toast notifications
    toast: {
        show(message, type = 'info', duration = 4000) {
            const icons = {
                success: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
                error: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
                warning: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
                info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'
            };

            const toast = document.createElement('div');
            toast.className = `toast ${type}`;
            toast.setAttribute('role', 'alert');
            toast.setAttribute('aria-live', 'polite');
            toast.innerHTML = `
                <svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    ${icons[type]}
                </svg>
                <span class="toast-message">${utils.escapeHtml(message)}</span>
                <button class="toast-close" aria-label="Dismiss notification">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            `;

            elements.toastContainer.appendChild(toast);

            // Auto dismiss
            const timeout = setTimeout(() => this.dismiss(toast), duration);

            // Manual dismiss
            toast.querySelector('.toast-close').addEventListener('click', () => {
                clearTimeout(timeout);
                this.dismiss(toast);
            });
        },

        dismiss(toast) {
            toast.style.animation = 'slideIn 0.3s ease reverse';
            setTimeout(() => toast.remove(), 300);
        },

        success(msg, duration) { this.show(msg, 'success', duration); },
        error(msg, duration) { this.show(msg, 'error', duration); },
        warning(msg, duration) { this.show(msg, 'warning', duration); },
        info(msg, duration) { this.show(msg, 'info', duration); }
    }
};

// ========================================
// Event Handlers
// ========================================
const handlers = {
    // Navigation
    handleNavClick(e) {
        e.preventDefault();
        const page = e.currentTarget.dataset.page;
        if (page) ui.showPage(page);
    },

    // Mobile menu
    toggleSidebar() {
        elements.sidebar.classList.toggle('open');
        elements.sidebarOverlay.classList.toggle('active');
    },

    // Theme toggle
    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        ui.renderAllCharts();
    },

    // Load theme
    loadTheme() {
        const saved = localStorage.getItem('theme') || 'dark';
        document.documentElement.setAttribute('data-theme', saved);
    },

    // Session form submit
    handleSessionSubmit(e) {
        e.preventDefault();

        const sessionData = {
            id: elements.sessionId.value || utils.generateId(),
            date: elements.sessionDate.value,
            category: elements.sessionCategory.value,
            title: elements.sessionTitle.value.trim(),
            duration: parseInt(elements.sessionDuration.value),
            intensity: elements.sessionIntensity.value,
            notes: elements.sessionNotes.value.trim(),
            createdAt: elements.sessionId.value ? storage.getById(elements.sessionId.value)?.createdAt : new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        // Validation
        if (!sessionData.date || !sessionData.category || !sessionData.title || !sessionData.duration) {
            ui.toast.error('Please fill in all required fields');
            return;
        }

        let success = false;
        if (currentEditingId) {
            success = storage.update(currentEditingId, sessionData);
            if (success) ui.toast.success('Session updated successfully');
        } else {
            success = storage.add(sessionData);
            if (success) ui.toast.success('Session added successfully');
        }

        if (success) {
            ui.closeModal();
            handlers.refreshCurrentPage();
        }
    },

    // Delete session
    handleDeleteClick(e) {
        const id = e.currentTarget.dataset.id;
        if (id) ui.openDeleteModal(id);
    },

    confirmDelete() {
        if (deleteTargetId) {
            const success = storage.delete(deleteTargetId);
            if (success) {
                ui.toast.success('Session deleted');
            } else {
                ui.toast.error('Failed to delete session');
            }
            ui.closeDeleteModal();
            handlers.refreshCurrentPage();
        }
    },

    // Edit session
    handleEditClick(e) {
        const id = e.currentTarget.dataset.id;
        const session = storage.getById(id);
        if (session) ui.openModal(session);
    },

    // Filters
    handleFilterChange() {
        handlers.refreshCurrentPage();
    },

    clearFilters() {
        elements.categoryFilter.value = '';
        elements.dateFilter.value = '';
        handlers.refreshCurrentPage();
    },

    // History filters
    handleHistoryFilterChange() {
        ui.renderHistory();
    },

    // Chart period
    handleChartPeriodChange(e) {
        chartPeriod = e.currentTarget.dataset.period;
        elements.chartBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.period === chartPeriod));
        // For now, only week is implemented
        ui.renderWeeklyChart();
    },

    // Refresh current page
    refreshCurrentPage() {
        switch (currentPage) {
            case 'dashboard':
                ui.renderDashboard();
                break;
            case 'sessions':
                ui.renderSessionsTable();
                break;
            case 'history':
                ui.renderHistory();
                break;
            case 'analytics':
                ui.renderAnalytics();
                break;
        }
    },

    // Keyboard shortcuts
    handleKeydown(e) {
        // Escape to close modals
        if (e.key === 'Escape') {
            if (elements.sessionModal.classList.contains('active')) ui.closeModal();
            if (elements.deleteModal.classList.contains('active')) ui.closeDeleteModal();
            if (elements.sidebar.classList.contains('open')) handlers.toggleSidebar();
        }

        // N for new session
        if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const activeElement = document.activeElement;
            if (activeElement.tagName !== 'INPUT' && activeElement.tagName !== 'TEXTAREA' && activeElement.tagName !== 'SELECT') {
                e.preventDefault();
                ui.openModal();
            }
        }

        // Arrow keys for chart period (when dashboard active)
        if (currentPage === 'dashboard' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            const activeBtn = document.querySelector('.chart-btn.active');
            const btns = Array.from(elements.chartBtns);
            const currentIndex = btns.indexOf(activeBtn);
            let newIndex = currentIndex;

            if (e.key === 'ArrowLeft') newIndex = (currentIndex - 1 + btns.length) % btns.length;
            if (e.key === 'ArrowRight') newIndex = (currentIndex + 1) % btns.length;

            btns[newIndex].click();
            btns[newIndex].focus();
        }
    },

    // Resize handler for charts
    handleResize: utils.debounce(() => {
        ui.renderAllCharts();
    }, 250)
};

// ========================================
// Initialize Application
// ========================================
function init() {
    // Load data
    storage.load();

    // Load theme
    handlers.loadTheme();

    // Set default date to today
    elements.sessionDate.value = new Date().toISOString().split('T')[0];

    // Event listeners
    // Navigation
    elements.navItems.forEach(item => item.addEventListener('click', handlers.handleNavClick));

    // Sidebar
    elements.sidebarToggle.addEventListener('click', handlers.toggleSidebar);
    elements.mobileMenuBtn.addEventListener('click', handlers.toggleSidebar);
    elements.sidebarOverlay.addEventListener('click', handlers.toggleSidebar);

    // Theme
    elements.themeToggle.addEventListener('click', handlers.toggleTheme);

    // Add session
    elements.addSessionBtn.addEventListener('click', () => ui.openModal());
    elements.firstSessionBtn.addEventListener('click', () => ui.openModal());

    // Modals
    elements.modalClose.addEventListener('click', ui.closeModal);
    elements.cancelBtn.addEventListener('click', ui.closeModal);
    elements.sessionModal.addEventListener('click', e => {
        if (e.target === elements.sessionModal) ui.closeModal();
    });
    elements.deleteModal.addEventListener('click', e => {
        if (e.target === elements.deleteModal) ui.closeDeleteModal();
    });
    elements.deleteCancel.addEventListener('click', e => ui.closeDeleteModal());
    elements.deleteConfirm.addEventListener('click', e => handlers.confirmDelete(e));

    // Forms
    elements.sessionForm.addEventListener('submit', e => handlers.handleSessionSubmit(e));

    // Delegated events for dynamic content
    document.addEventListener('click', e => {
        const editBtn = e.target.closest('.edit-btn');
        const deleteBtn = e.target.closest('.delete-btn');
        if (editBtn) handlers.handleEditClick({ currentTarget: editBtn });
        if (deleteBtn) handlers.handleDeleteClick({ currentTarget: deleteBtn });
    });

    // Filters
    elements.categoryFilter.addEventListener('change', e => handlers.handleFilterChange(e));
    elements.dateFilter.addEventListener('change', e => handlers.handleFilterChange(e));
    elements.clearFilters.addEventListener('click', e => handlers.clearFilters(e));

    // History filters
    elements.historyCategoryFilter.addEventListener('change', e => handlers.handleHistoryFilterChange(e));
    elements.historySortFilter.addEventListener('change', e => handlers.handleHistoryFilterChange(e));

    // Chart controls
    elements.chartBtns.forEach(btn => btn.addEventListener('click', e => handlers.handleChartPeriodChange(e)));

    // Keyboard
    document.addEventListener('keydown', e => handlers.handleKeydown(e));

    // Resize
    window.addEventListener('resize', handlers.handleResize);

    // Initial render
    ui.showPage('dashboard');

    console.log('Football Training Tracker initialized');
}

// Start the app
document.addEventListener('DOMContentLoaded', init);