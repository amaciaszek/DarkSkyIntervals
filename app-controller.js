/**
 * App Controller - Main application controller managing all components
 */

class AppController {
  constructor() {
    this.currentView = 'timeline';
    this.globalData = null;
    this.selectedInterval = null;
    
    // Initialize components
    this.locationManager = new LocationManager();
    this.calculationEngine = new CalculationEngine();
    this.timelineRenderer = new TimelineRenderer();
    this.cardRenderer = new CardRenderer();
    
    // Set up callbacks
    this.locationManager.setCoordinatesChangedCallback(() => this.recalculate());
    
    // Make global for HTML handlers
    window.appController = this;
    window.locationManager = this.locationManager;
    
    this.init();
  }

  /**
   * Initialize the application
   */
  async init() {
    this.setupEventListeners();
    this.initializeDefaultValues();
    
    // Initial calculation
    try {
      const { lat, lon } = this.locationManager.getCoordinates();
      const threshold = parseFloat(document.getElementById('sunThreshold').value);
      this.globalData = await this.calculationEngine.calculateIntervalsWithNewMoonRule(threshold, lat, lon);
      this.renderChart(this.globalData);
    } catch (err) {
      console.error('Error on initial load:', err);
      document.getElementById('chartContainer').innerHTML =
        `<div class="loading">Error: ${err.message}</div>`;
    }
  }

  /**
   * Set up all event listeners
   */
  setupEventListeners() {
    // View toggle buttons
    const toggleButtons = document.querySelectorAll('.toggle-btn');
    toggleButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        toggleButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentView = btn.dataset.view;
        if (this.globalData) this.renderChart(this.globalData);
      });
    });

    // Control buttons
    document.getElementById('updateBtn').addEventListener('click', () => this.recalculate());
    document.getElementById('detectLocationBtn').addEventListener('click', () => this.detectLocation());
    document.getElementById('showMapBtn').addEventListener('click', () => this.locationManager.showMap());
    
    // Show empty days checkbox
    document.getElementById('showEmptyDays').addEventListener('change', () => {
      if (this.globalData) {
        this.recalculate();
      }
    });
    
    // Starting date picker
    document.getElementById('startingDate').addEventListener('change', () => {
      if (this.globalData) {
        this.recalculate();
      }
    });

    // Mobile detail panel close
    document.addEventListener('click', e => {
      if (e.target.classList.contains('detail-panel') || 
          (e.target.textContent === '×' && e.target.parentElement.classList.contains('detail-panel'))) {
        this.hideDetailPanel();
        this.clearAllSelections();
      }
    });

    // Regular click outside handler
    document.addEventListener('click', e => {
      if (!e.target.closest('.interval-card, .timeline-interval, .detail-panel')) {
        if (!window.matchMedia('(max-width: 768px)').matches) {
          this.hideDetailPanel();
          this.clearAllSelections();
        }
      }
    });
  }

  /**
   * Initialize default values
   */
  initializeDefaultValues() {
    // Set default date to today
    const today = new Date();
    document.getElementById('startingDate').value = today.toISOString().split('T')[0];
  }

  /**
   * Detect user location
   */
  async detectLocation() {
    try {
      await this.locationManager.detectLocation();
      await this.recalculate();
    } catch (error) {
      console.error('Location detection failed:', error);
    }
  }

  /**
   * Recalculate intervals
   */
  async recalculate() {
    const updateBtn = document.getElementById('updateBtn');
    const threshold = parseFloat(document.getElementById('sunThreshold').value);
    const showEmptyDays = document.getElementById('showEmptyDays').checked;
    const startingDateInput = document.getElementById('startingDate').value;

    updateBtn.disabled = true;
    updateBtn.textContent = '🔄 Calculating...';
    document.getElementById('chartContainer').innerHTML = '<div class="loading">Calculating...</div>';

    try {
      const { lat, lon } = this.locationManager.getCoordinates();
      
      // Parse custom start date if provided
      const customStartDate = startingDateInput ? new Date(startingDateInput) : null;
      
      // Calculate intervals with NEW MOON RULE and custom start date
      this.globalData = await this.calculationEngine.calculateIntervalsWithNewMoonRule(threshold, lat, lon, customStartDate);
      
      // If showEmptyDays is enabled, add empty day entries
      if (showEmptyDays) {
        this.globalData = this.calculationEngine.addEmptyDays(this.globalData);
      }
      
      this.renderChart(this.globalData);
    } catch (err) {
      console.error('Error calculating intervals:', err);
      document.getElementById('chartContainer').innerHTML = `<div class="loading">Error: ${err.message}</div>`;
    } finally {
      updateBtn.disabled = false;
      updateBtn.textContent = '🔄 Update';
    }
  }

  /**
   * Render chart based on current view
   */
  renderChart(data) {
    this.hideDetailPanel();
    
    switch(this.currentView) {
      case 'timeline':
        this.timelineRenderer.renderMobileTimeline(data);
        break;
      case 'cards':
        this.cardRenderer.renderCards(data);
        break;
      case 'hybrid':
        this.cardRenderer.renderHybrid(data);
        break;
    }
    
    this.updateStats(data);
  }

  /**
   * Show detail panel for selected interval
   */
  showDetailPanel(interval) {
    this.selectedInterval = interval;
    const panel = document.getElementById('detailPanel');
    
    document.getElementById('detailDate').textContent = interval.dayLabel;
    document.getElementById('detailDay').textContent = interval.startDT.weekdayLong;
    document.getElementById('detailStartTime').textContent = interval.startDT.toFormat('h:mm a');
    document.getElementById('detailEndTime').textContent = interval.endDT.toFormat('h:mm a');
    document.getElementById('detailDuration').textContent = `${interval.duration.toFixed(1)} hours`;
    
    if (interval.moonPhase) {
      document.getElementById('detailMoonPhase').textContent = interval.moonPhase.phaseName;
      document.getElementById('detailMoonIllumination').textContent = `${interval.moonPhase.illuminationPercent}%`;
      document.getElementById('detailMoonAge').textContent = interval.moonPhase.age.toFixed(1);
      document.getElementById('detailNextNew').textContent = interval.moonPhase.daysToNewMoon.toFixed(1);
      document.getElementById('detailNextFull').textContent = interval.moonPhase.daysToFullMoon.toFixed(1);
      
      const moonVisual = document.getElementById('detailMoonVisual');
      moonVisual.className = `moon-phase-visual detail-moon-visual moon-${interval.moonPhase.phaseType}`;
    }
    
    // Update detail timeline bar
    const totalMinutes = 19 * 60; // 4 PM to 11 AM = 19 hours
    
    // Convert interval times to timeline coordinates
    let startHour = interval.startDT.hour + interval.startDT.minute / 60;
    let endHour = interval.endDT.hour + interval.endDT.minute / 60;
    
    // Convert to timeline coordinates (4 PM = 0, 11 AM next day = 19)
    if (startHour >= 16) {
      startHour = startHour - 16; // 4 PM = 0, 5 PM = 1, etc.
    } else {
      startHour = startHour + 8; // 12 AM = 8, 1 AM = 9, etc.
    }
    
    if (endHour >= 16) {
      endHour = endHour - 16;
    } else {
      endHour = endHour + 8;
    }
    
    if (endHour < startHour) {
      endHour += 24;
    }
    
    const startPercent = (startHour / 19) * 100;
    const widthPercent = ((endHour - startHour) / 19) * 100;
    
    const timelineBar = document.getElementById('detailTimelineBar');
    timelineBar.style.left = `${startPercent}%`;
    timelineBar.style.width = `${widthPercent}%`;
    
    panel.classList.add('visible');
  }

  /**
   * Hide detail panel
   */
  hideDetailPanel() {
    this.selectedInterval = null;
    document.getElementById('detailPanel').classList.remove('visible');
  }

  /**
   * Clear all selections
   */
  clearAllSelections() {
    document.querySelectorAll('.timeline-row, .timeline-interval, .interval-card')
            .forEach(el => el.classList.remove('selected'));
  }

  /**
   * Update statistics display
   */
  updateStats(data) {
    const { intervals, totalDarkHours, longestInterval, shortestInterval, sunThreshold, newMoonRuleCount } = data;
    
    // Filter out empty days for stats
    const actualIntervals = intervals.filter(iv => !iv.isEmpty);
    const emptyDays = intervals.filter(iv => iv.isEmpty).length;
    const newMoonIntervals = actualIntervals.filter(iv => iv.moonPhase?.newMoonRule).length;
    
    if (actualIntervals.length === 0) {
      document.getElementById('stats').innerHTML = `
        <div class="stat-item">
          <div class="stat-value">0</div>
          <div class="stat-label">Intervals</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${emptyDays}</div>
          <div class="stat-label">Empty Days</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${sunThreshold}°</div>
          <div class="stat-label">Threshold</div>
        </div>
      `;
      return;
    }

    const avgDarkHours = totalDarkHours / actualIntervals.length;
    
    let statsHtml = `
      <div class="stat-item">
        <div class="stat-value">${actualIntervals.length}</div>
        <div class="stat-label">Dark Intervals</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${avgDarkHours.toFixed(1)}h</div>
        <div class="stat-label">Average</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${longestInterval.toFixed(1)}h</div>
        <div class="stat-label">Longest</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${totalDarkHours.toFixed(0)}h</div>
        <div class="stat-label">Total Hours</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">${sunThreshold}°</div>
        <div class="stat-label">Threshold</div>
      </div>
    `;
    
    // Add new moon rule stat if any intervals used it
    if (newMoonIntervals > 0) {
      statsHtml += `
        <div class="stat-item">
          <div class="stat-value">${newMoonIntervals}</div>
          <div class="stat-label">New Moon Rule</div>
        </div>
      `;
    }
    
    // Add empty days stat if showing empty days
    if (emptyDays > 0) {
      statsHtml = `
        <div class="stat-item">
          <div class="stat-value">${actualIntervals.length}</div>
          <div class="stat-label">Dark Intervals</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${emptyDays}</div>
          <div class="stat-label">Empty Days</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${avgDarkHours.toFixed(1)}h</div>
          <div class="stat-label">Average</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${totalDarkHours.toFixed(0)}h</div>
          <div class="stat-label">Total Hours</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">${sunThreshold}°</div>
          <div class="stat-label">Threshold</div>
        </div>
        ${newMoonIntervals > 0 ? `
        <div class="stat-item">
          <div class="stat-value">${newMoonIntervals}</div>
          <div class="stat-label">New Moon Rule</div>
        </div>
        ` : ''}
      `;
    }
    
    document.getElementById('stats').innerHTML = statsHtml;
  }
}

/**
 * Global functions for HTML onclick handlers and mobile controls
 */

// Toggle controls on mobile
function toggleControls() {
  const controls = document.getElementById('controls');
  const toggle = document.getElementById('controlsToggle');
  
  if (controls.classList.contains('collapsed')) {
    controls.classList.remove('collapsed');
    controls.classList.add('expanded');
    toggle.textContent = '▲';
  } else {
    controls.classList.remove('expanded');
    controls.classList.add('collapsed');
    toggle.textContent = '▼';
  }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new AppController();
});