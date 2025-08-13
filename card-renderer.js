/**
 * Card Renderer - Handles the card view rendering and interactions
 */

class CardRenderer {
  constructor() {
    this.selectedInterval = null;
  }

  /**
   * Render the cards view
   */
  renderCards(data) {
    const container = document.getElementById('chartContainer');
    container.innerHTML = '';
    container.className = 'intervals-container';
    
    const { intervals } = data;
    
    // Filter out empty days for cards view (or include them if showEmptyDays is checked)
    const displayIntervals = document.getElementById('showEmptyDays').checked ? 
      intervals : 
      intervals.filter(iv => !iv.isEmpty);
    
    if (displayIntervals.length === 0) {
      container.innerHTML = `<div style="text-align: center; padding: 30px; color: #666;">No intervals found</div>`;
      return;
    }

    displayIntervals.forEach((interval, index) => {
      const card = this.createIntervalCard(interval);
      container.appendChild(card);
    });
  }

  /**
   * Create individual interval card
   */
  createIntervalCard(interval) {
    const card = document.createElement('div');
    card.className = 'interval-card';
    
    if (interval.isEmpty) {
      // Empty day card styling
      card.style.background = 'linear-gradient(135deg, #95a5a6 0%, #7f8c8d 100%)';
    }
    
    const dayOfWeek = interval.startDT.weekdayLong;
    const duration = interval.duration.toFixed(1);
    
    // Create card header
    const headerHTML = this.createCardHeader(interval, dayOfWeek, duration);
    
    // Create time and timeline info
    const timeAndTimelineHTML = this.createTimeAndTimeline(interval);
    
    // Create moon phase info
    const moonPhaseHTML = this.createMoonPhaseInfo(interval);
    
    card.innerHTML = `
      ${headerHTML}
      ${timeAndTimelineHTML}
      ${moonPhaseHTML}
    `;
    
    // Add click handler
    card.addEventListener('click', () => {
      this.clearSelections();
      card.classList.add('selected');
      
      if (!interval.isEmpty && window.appController) {
        window.appController.showDetailPanel(interval);
      }
    });
    
    return card;
  }

  /**
   * Create card header with date and duration
   */
  createCardHeader(interval, dayOfWeek, duration) {
    return `
      <div class="card-header">
        <div class="date-info">
          <div class="date">${interval.dayLabel}</div>
          <div class="day">${dayOfWeek}</div>
        </div>
        <div class="duration-badge">${interval.isEmpty ? '0.0h' : duration + 'h'}</div>
      </div>
    `;
  }

  /**
   * Create time and timeline visualization
   */
  createTimeAndTimeline(interval) {
    if (interval.isEmpty) {
      return `
        <div class="time-info">
          <div class="time-range">
            <span style="color: rgba(255,255,255,0.8); font-style: italic;">No dark time available</span>
          </div>
        </div>
      `;
    }

    // Regular interval content with timeline bar
    const startTime = interval.startDT.toFormat('h:mm a');
    const endTime = interval.endDT.toFormat('h:mm a');
    
    // Calculate timeline bar positioning (relative to the 19-hour span: 4 PM to 11 AM)
    const { startPercent, widthPercent } = this.calculateTimelinePosition(interval);
    
    return `
      <div class="time-info">
        <div class="time-range">
          <span class="start-time">${startTime}</span>
          <span class="arrow">→</span>
          <span class="end-time">${endTime}</span>
        </div>
      </div>
      
      <div class="timeline-container">
        <div class="timeline-track">
          <div class="timeline-bar" style="left: ${startPercent}%; width: ${widthPercent}%;"></div>
        </div>
        <div class="timeline-labels">
          <span class="timeline-start">4 PM</span>
          <span class="timeline-mid">12 AM</span>
          <span class="timeline-end">11 AM</span>
        </div>
      </div>
    `;
  }

  /**
   * Calculate timeline position for visualization
   */
  calculateTimelinePosition(interval) {
    let startHour = interval.startDT.hour + interval.startDT.minute / 60;
    let endHour = interval.endDT.hour + interval.endDT.minute / 60;
    
    // Convert to timeline coordinates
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
    
    const totalTimelineHours = 19; // 4 PM to 11 AM
    const startPercent = (startHour / totalTimelineHours) * 100;
    const widthPercent = ((endHour - startHour) / totalTimelineHours) * 100;
    
    return { startPercent, widthPercent };
  }

  /**
   * Create moon phase information display
   */
  createMoonPhaseInfo(interval) {
    if (!interval.moonPhase) {
      return '';
    }

    return `
      <div class="card-moon-info">
        <div class="moon-phase-display">
          <div class="moon-phase-text">
            <div class="moon-phase-visual moon-${interval.moonPhase.phaseType}"></div>
            <span>${interval.moonPhase.phaseName}</span>
          </div>
          <div class="moon-illumination">${interval.moonPhase.illuminationPercent}%</div>
        </div>
      </div>
    `;
  }

  /**
   * Render hybrid view (compact timeline + cards)
   */
  renderHybrid(data) {
    // For mobile, hybrid view is just cards view
    if (window.innerWidth <= 768) {
      this.renderCards(data);
      return;
    }
    
    const container = document.getElementById('chartContainer');
    container.innerHTML = '';
    
    // Create a compact timeline at the top
    const timelineDiv = this.createCompactTimeline(data);
    container.appendChild(timelineDiv);
    
    // Create cards container below
    const cardsDiv = this.createHybridCards(data);
    container.appendChild(cardsDiv);
  }

  /**
   * Create compact timeline for hybrid view
   */
  createCompactTimeline(data) {
    const timelineDiv = document.createElement('div');
    timelineDiv.style.marginBottom = '20px';
    timelineDiv.className = 'timeline-view';
    timelineDiv.style.padding = '15px';
    
    const { intervals, sunThreshold } = data;
    
    if (intervals.length === 0) {
      return timelineDiv;
    }

    // Render compact timeline header
    const headerDiv = document.createElement('div');
    headerDiv.className = 'timeline-header';
    headerDiv.innerHTML = `
      <div class="timeline-title" style="font-size: 16px;">Quick Overview with Moon Phases</div>
      <div class="timeline-legend">
        <span>${intervals.length} nights</span>
        <span>Sun < ${sunThreshold}°</span>
        <span style="color: #ff6b6b;">● Short</span>
        <span style="color: #667eea;">● Medium</span>
        <span style="color: #26de81;">● Long</span>
      </div>
    `;
    timelineDiv.appendChild(headerDiv);

    // Compact timeline grid
    const gridDiv = document.createElement('div');
    gridDiv.className = 'timeline-grid';
    gridDiv.style.minWidth = '900px';
    
    // Simplified hour labels
    const hoursDiv = document.createElement('div');
    hoursDiv.className = 'timeline-hours';
    const hours = ['6PM', '8PM', '10PM', '12AM', '2AM', '4AM', '6AM', '8AM'];
    hours.forEach(hour => {
      const span = document.createElement('span');
      span.textContent = hour;
      span.style.fontSize = '10px';
      hoursDiv.appendChild(span);
    });
    gridDiv.appendChild(hoursDiv);

    // Compact timeline rows
    const rowsDiv = document.createElement('div');
    rowsDiv.className = 'timeline-rows';
    
    intervals.slice(0, 7).forEach((interval, index) => {
      const row = this.createCompactTimelineRow(interval, index, intervals);
      rowsDiv.appendChild(row);
    });
    
    gridDiv.appendChild(rowsDiv);
    timelineDiv.appendChild(gridDiv);
    
    return timelineDiv;
  }

  /**
   * Create compact timeline row for hybrid view
   */
  createCompactTimelineRow(interval, index, allIntervals) {
    const row = document.createElement('div');
    row.className = 'timeline-row';
    row.style.minHeight = '28px';
    
    const dateDiv = document.createElement('div');
    dateDiv.className = 'timeline-date';
    dateDiv.textContent = interval.dayLabel;
    dateDiv.style.fontSize = '11px';
    row.appendChild(dateDiv);
    
    const barContainer = document.createElement('div');
    barContainer.className = 'timeline-bar-container';
    barContainer.style.height = '24px';
    
    if (!interval.isEmpty) {
      const startPercent = (interval.x0 / 19) * 100;
      const widthPercent = ((interval.x1 - interval.x0) / 19) * 100;
      
      const intervalBar = document.createElement('div');
      intervalBar.className = `timeline-interval ${this.getDurationClass(interval.duration)}`;
      intervalBar.style.left = `${startPercent}%`;
      intervalBar.style.width = `${Math.max(widthPercent, 8)}%`;
      intervalBar.style.height = '20px';
      intervalBar.style.top = '2px';
      
      const intervalText = document.createElement('div');
      intervalText.className = 'timeline-interval-duration';
      intervalText.style.fontSize = '9px';
      intervalText.textContent = `${interval.duration.toFixed(1)}h`;
      
      intervalBar.addEventListener('click', () => {
        this.clearSelections();
        
        row.classList.add('selected');
        intervalBar.classList.add('selected');
        
        const cardIndex = allIntervals.indexOf(interval);
        const card = document.querySelectorAll('.interval-card')[cardIndex];
        if (card) {
          card.classList.add('selected');
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        
        if (window.appController) {
          window.appController.showDetailPanel(interval);
        }
      });
      
      intervalBar.appendChild(intervalText);
      barContainer.appendChild(intervalBar);
    }
    
    row.appendChild(barContainer);
    
    // Compact moon phase indicator
    const moonPhaseDiv = document.createElement('div');
    moonPhaseDiv.className = 'timeline-moon-phase';
    moonPhaseDiv.style.width = '35px';
    if (interval.moonPhase) {
      const moonVisual = this.createMoonPhaseVisual(interval.moonPhase);
      moonVisual.style.width = '16px';
      moonVisual.style.height = '16px';
      moonPhaseDiv.appendChild(moonVisual);
    } else {
      moonPhaseDiv.innerHTML = '<div style="color: #999; font-size: 10px;">N/A</div>';
    }
    row.appendChild(moonPhaseDiv);
    
    return row;
  }

  /**
   * Create cards container for hybrid view
   */
  createHybridCards(data) {
    const cardsDiv = document.createElement('div');
    cardsDiv.className = 'intervals-container';
    cardsDiv.style.maxHeight = '400px';
    
    const { intervals } = data;
    
    intervals.forEach((interval, index) => {
      const card = this.createHybridCard(interval, index, intervals);
      cardsDiv.appendChild(card);
    });
    
    return cardsDiv;
  }

  /**
   * Create card for hybrid view with timeline sync
   */
  createHybridCard(interval, index, allIntervals) {
    const card = document.createElement('div');
    card.className = 'interval-card';
    
    const dayOfWeek = interval.startDT.weekdayLong;
    const startTime = interval.startDT.toFormat('h:mm a');
    const endTime = interval.endDT.toFormat('h:mm a');
    const duration = interval.duration.toFixed(1);
    
    const { startPercent, widthPercent } = this.calculateTimelinePosition(interval);
    
    // Moon phase info for cards
    const moonPhaseHTML = this.createMoonPhaseInfo(interval);
    
    card.innerHTML = `
      <div class="card-header">
        <div class="date-info">
          <div class="date">${interval.dayLabel}</div>
          <div class="day">${dayOfWeek}</div>
        </div>
        <div class="duration-badge">${duration}h</div>
      </div>
      
      <div class="time-info">
        <div class="time-range">
          <span class="start-time">${startTime}</span>
          <span class="arrow">→</span>
          <span class="end-time">${endTime}</span>
        </div>
      </div>
      
      <div class="timeline-container">
        <div class="timeline-track">
          <div class="timeline-bar" style="left: ${startPercent}%; width: ${widthPercent}%;"></div>
        </div>
        <div class="timeline-labels">
          <span class="timeline-start">4 PM</span>
          <span class="timeline-mid">12 AM</span>
          <span class="timeline-end">11 AM</span>
        </div>
      </div>
      
      ${moonPhaseHTML}
    `;
    
    card.addEventListener('click', () => {
      this.clearSelections();
      
      card.classList.add('selected');
      
      // Select corresponding timeline row if visible
      if (index < 7) {
        const timelineRows = document.querySelectorAll('.timeline-row');
        const timelineIntervals = document.querySelectorAll('.timeline-interval');
        if (timelineRows[index] && timelineIntervals[index]) {
          timelineRows[index].classList.add('selected');
          timelineIntervals[index].classList.add('selected');
        }
      }
      
      if (window.appController) {
        window.appController.showDetailPanel(interval);
      }
    });
    
    return card;
  }

  /**
   * Create moon phase visual element
   */
  createMoonPhaseVisual(phase) {
    const div = document.createElement('div');
    div.className = `moon-phase-visual moon-${phase.phaseType}`;
    return div;
  }

  /**
   * Get duration-based CSS class
   */
  getDurationClass(duration) {
    if (duration < 2) return 'short';
    if (duration < 5) return 'medium';
    return 'long';
  }

  /**
   * Clear all selections
   */
  clearSelections() {
    document.querySelectorAll('.timeline-row').forEach(r => r.classList.remove('selected'));
    document.querySelectorAll('.timeline-interval').forEach(i => i.classList.remove('selected'));
    document.querySelectorAll('.interval-card').forEach(c => c.classList.remove('selected'));
  }
}