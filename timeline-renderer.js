/**
 * Timeline Renderer - Handles the timeline view rendering and interactions
 */

class TimelineRenderer {
  constructor() {
    this.selectedInterval = null;
  }

  /**
   * Render the mobile-optimized timeline view
   */
  renderMobileTimeline(data) {
    const container = document.getElementById('chartContainer');
    container.innerHTML = '';
    container.className = 'timeline-view';
    
    const { intervals, sunThreshold } = data;
    
    if (intervals.length === 0) {
      container.innerHTML = `<div style="text-align: center; padding: 30px; color: #666;">No dark sky intervals found</div>`;
      return;
    }

    // STEP 1: Analyze actual data to find dynamic time range
    const { rangeStart, rangeEnd, dynamicSpan } = this.calculateTimeRange(intervals);
    
    console.log(`Dynamic timeline range: ${rangeStart} to ${rangeEnd} (${dynamicSpan} hours)`);
    
    // Create header
    this.createTimelineHeader(container, intervals, sunThreshold);
    
    // Create timeline grid
    const gridDiv = document.createElement('div');
    gridDiv.className = 'timeline-grid';
    
    // Create hour labels
    this.createHourLabels(gridDiv, rangeStart, rangeEnd, dynamicSpan);
    
    // Create timeline rows
    this.createTimelineRows(gridDiv, intervals, rangeStart, dynamicSpan);
    
    container.appendChild(gridDiv);
  }

  /**
   * Calculate dynamic time range based on actual intervals
   */
  calculateTimeRange(intervals) {
    let earliestHour = 24, latestHour = 0;
    const actualIntervals = intervals.filter(iv => !iv.isEmpty);
    
    actualIntervals.forEach(interval => {
      let startHour = interval.startDT.hour + interval.startDT.minute / 60;
      let endHour = interval.endDT.hour + interval.endDT.minute / 60;
      
      // Convert to evening-to-morning timeline (16:00 = 0, 17:00 = 1, etc.)
      if (startHour >= 16) startHour -= 16;
      else startHour += 8;
      
      if (endHour >= 16) endHour -= 16;
      else endHour += 8;
      
      if (endHour < startHour) endHour += 24;
      
      earliestHour = Math.min(earliestHour, startHour);
      latestHour = Math.max(latestHour, endHour);
    });
    
    // Add padding to the range
    const rangeStart = Math.max(0, Math.floor(earliestHour - 0.25));
    const rangeEnd = Math.min(19, Math.ceil(latestHour + 0.25));
    const dynamicSpan = rangeEnd - rangeStart;
    
    return { rangeStart, rangeEnd, dynamicSpan };
  }

  /**
   * Create timeline header
   */
  createTimelineHeader(container, intervals, sunThreshold) {
    const headerDiv = document.createElement('div');
    headerDiv.className = 'timeline-header';
    const isMobile = window.innerWidth <= 768;
    
    headerDiv.innerHTML = `
      <div class="timeline-title">Dark Sky Timeline</div>
      <div class="timeline-legend">
        <span>📅 ${intervals.length} nights</span>
        <span>🌞 Sun < ${sunThreshold}°</span>
        <span>🌙 Moon down</span>
        ${isMobile ? '<br>' : ''}
        <span style="color: #ff6b6b;">● Short</span>
        <span style="color: #667eea;">● Medium</span>
        <span style="color: #26de81;">● Long</span>
      </div>
    `;
    container.appendChild(headerDiv);
  }

  /**
   * Create hour labels that match timeline positioning
   */
  createHourLabels(gridDiv, rangeStart, rangeEnd, dynamicSpan) {
    const isMobileView = window.innerWidth <= 768;
    const dynamicHours = this.createDynamicHourMarkers(rangeStart, rangeEnd, dynamicSpan, isMobileView);
    
    const hoursDiv = document.createElement('div');
    hoursDiv.className = 'timeline-hours';
    
    // Match timeline-bar-container positioning exactly
    hoursDiv.style.display = 'flex';
    hoursDiv.style.justifyContent = 'space-between';
    hoursDiv.style.margin = '0 6px';
    hoursDiv.style.marginBottom = '15px';
    hoursDiv.style.paddingLeft = isMobileView ? '45px' : '95px';
    hoursDiv.style.paddingRight = isMobileView ? '38px' : '60px';
    
    if (isMobileView) {
      // Mobile: Vertical labels
      dynamicHours.forEach(hour => {
        const span = document.createElement('span');
        span.innerHTML = `<div style="writing-mode: vertical-lr; text-orientation: mixed; text-align: center; position: relative;">
          <span style="font-size: 10px; font-weight: 600; color: #333;">${hour.shortLabel}</span><br>
          <span style="font-size: 7px; color: #666; font-weight: 400;">${hour.period}</span>
          <div style="position: absolute; bottom: -8px; left: 50%; transform: translateX(-50%); width: 1px; height: 6px; background-color: #999;"></div>
        </div>`;
        span.style.textAlign = 'center';
        span.style.height = '25px';
        span.style.display = 'flex';
        span.style.justifyContent = 'center';
        span.style.alignItems = 'flex-start';
        hoursDiv.appendChild(span);
      });
    } else {
      // Desktop: Horizontal labels  
      dynamicHours.forEach(hour => {
        const span = document.createElement('span');
        span.textContent = hour.label;
        span.style.textAlign = 'center';
        span.style.fontSize = '11px';
        span.style.color = '#666';
        span.style.fontWeight = '500';
        hoursDiv.appendChild(span);
      });
    }
    
    gridDiv.appendChild(hoursDiv);
  }

  /**
   * Create dynamic hour markers based on data range
   */
  createDynamicHourMarkers(rangeStart, rangeEnd, dynamicSpan, isMobileView) {
    const hours = [];
    
    const timelineHourToRealHour = (timelineHour) => {
      const realHour = timelineHour <= 7 ? timelineHour + 16 : timelineHour - 8;
      return realHour >= 24 ? realHour - 24 : realHour < 0 ? realHour + 24 : realHour;
    };
    
    if (isMobileView) {
      // Mobile: Create 3-4 key markers across the dynamic range
      const step = Math.max(1, Math.floor(dynamicSpan / 3));
      for (let i = rangeStart; i <= rangeEnd; i += step) {
        if (hours.length < 4) { // Max 4 markers for mobile
          const realHour = timelineHourToRealHour(i);
          const period = realHour < 12 ? 'AM' : 'PM';
          const displayHour = realHour === 0 ? 12 : realHour > 12 ? realHour - 12 : realHour;
          hours.push({ 
            timelinePos: i, 
            realHour: realHour,
            label: `${displayHour}${period}`,
            shortLabel: `${displayHour}`,
            period: period
          });
        }
      }
    } else {
      // Desktop: Create markers for each hour in the range
      for (let i = rangeStart; i <= rangeEnd; i++) {
        const realHour = timelineHourToRealHour(i);
        const period = realHour < 12 ? 'AM' : 'PM';
        const displayHour = realHour === 0 ? 12 : realHour > 12 ? realHour - 12 : realHour;
        hours.push({ 
          timelinePos: i, 
          realHour: realHour,
          label: `${displayHour}${period}`
        });
      }
    }
    
    return hours;
  }

  /**
   * Create timeline rows with intervals and moon phases
   */
  createTimelineRows(gridDiv, intervals, rangeStart, dynamicSpan) {
    const rowsDiv = document.createElement('div');
    rowsDiv.className = 'timeline-rows';
    
    intervals.forEach((interval, index) => {
      const row = this.createTimelineRow(interval, rangeStart, dynamicSpan);
      rowsDiv.appendChild(row);
    });
    
    gridDiv.appendChild(rowsDiv);
  }

  /**
   * Create individual timeline row
   */
  createTimelineRow(interval, rangeStart, dynamicSpan) {
    const row = document.createElement('div');
    row.className = 'timeline-row';
    
    // Date label
    const dateDiv = this.createDateLabel(interval);
    row.appendChild(dateDiv);
    
    // Bar container
    const barContainer = this.createBarContainer(interval, rangeStart, dynamicSpan, row);
    row.appendChild(barContainer);
    
    // Moon phase column
    const moonPhaseDiv = this.createMoonPhaseColumn(interval);
    row.appendChild(moonPhaseDiv);
    
    return row;
  }

  /**
   * Create date label for timeline row
   */
  createDateLabel(interval) {
    const dateDiv = document.createElement('div');
    dateDiv.className = 'timeline-date';
    
    if (interval.isEmpty) {
      // Empty day display
      const dateMain = document.createElement('div');
      dateMain.className = 'date-main';
      dateMain.textContent = window.innerWidth <= 480 ? 
        interval.startDT.toFormat('M/d') : 
        interval.dayLabel;
      
      const weekday = document.createElement('div');
      weekday.className = 'date-weekday';
      weekday.textContent = interval.startDT.toFormat('ccc');
      weekday.style.color = '#999';
      
      dateDiv.appendChild(dateMain);
      dateDiv.appendChild(weekday);
    } else {
      // Regular interval display
      const dateMain = document.createElement('div');
      dateMain.className = 'date-main';
      dateMain.textContent = window.innerWidth <= 480 ? 
        interval.startDT.toFormat('M/d') : 
        interval.dayLabel;
      
      const weekday = document.createElement('div');
      weekday.className = 'date-weekday';
      weekday.textContent = interval.startDT.toFormat('ccc');
      
      dateDiv.appendChild(dateMain);
      dateDiv.appendChild(weekday);
    }
    
    return dateDiv;
  }

  /**
   * Create bar container with interval visualization
   */
  createBarContainer(interval, rangeStart, dynamicSpan, row) {
    const barContainer = document.createElement('div');
    barContainer.className = 'timeline-bar-container';
    
    if (!interval.isEmpty) {
      // Calculate positioning within the dynamic range
      let intervalStartHour = interval.startDT.hour + interval.startDT.minute / 60;
      let intervalEndHour = interval.endDT.hour + interval.endDT.minute / 60;
      
      // Convert to timeline coordinates
      if (intervalStartHour >= 16) intervalStartHour -= 16;
      else intervalStartHour += 8;
      
      if (intervalEndHour >= 16) intervalEndHour -= 16;
      else intervalEndHour += 8;
      
      if (intervalEndHour < intervalStartHour) intervalEndHour += 24;
      
      // Map to dynamic range (0-100% within the dynamic span)
      const startPercent = ((intervalStartHour - rangeStart) / dynamicSpan) * 100;
      const endPercent = ((intervalEndHour - rangeStart) / dynamicSpan) * 100;
      const widthPercent = endPercent - startPercent;
      
      const intervalBar = this.createIntervalBar(interval, startPercent, widthPercent, row);
      barContainer.appendChild(intervalBar);
    } else {
      // Empty day indicator
      const emptyIndicator = document.createElement('div');
      emptyIndicator.style.width = '100%';
      emptyIndicator.style.height = '20px';
      emptyIndicator.style.display = 'flex';
      emptyIndicator.style.alignItems = 'center';
      emptyIndicator.style.justifyContent = 'center';
      emptyIndicator.style.color = '#ccc';
      emptyIndicator.style.fontSize = '10px';
      emptyIndicator.textContent = '— No dark time —';
      barContainer.appendChild(emptyIndicator);
    }
    
    return barContainer;
  }

  /**
   * Create interval bar with content and click handler
   */
  createIntervalBar(interval, startPercent, widthPercent, row) {
    const intervalBar = document.createElement('div');
    intervalBar.className = `timeline-interval ${this.getDurationClass(interval.duration)}`;
    intervalBar.style.left = `${Math.max(0, startPercent)}%`;
    intervalBar.style.width = `${Math.max(widthPercent, 3)}%`;
    
    // Content
    const intervalContent = document.createElement('div');
    intervalContent.className = 'timeline-interval-content';
    
    const durationSpan = document.createElement('div');
    durationSpan.className = 'timeline-interval-duration';
    durationSpan.textContent = `${interval.duration.toFixed(1)}h`;
    
    const timesSpan = document.createElement('div');
    timesSpan.className = 'timeline-interval-times';
    const startTime = interval.startDT.toFormat(window.innerWidth <= 480 ? 'h:mm' : 'h:mm a');
    const endTime = interval.endDT.toFormat(window.innerWidth <= 480 ? 'h:mm' : 'h:mm a');
    timesSpan.textContent = `${startTime}-${endTime}`;
    
    intervalContent.appendChild(durationSpan);
    intervalContent.appendChild(timesSpan);
    
    // Click handler
    intervalBar.addEventListener('click', (e) => {
      e.stopPropagation();
      this.clearSelections();
      
      row.classList.add('selected');
      intervalBar.classList.add('selected');
      
      if (window.appController) {
        window.appController.showDetailPanel(interval);
      }
    });
    
    intervalBar.appendChild(intervalContent);
    return intervalBar;
  }

  /**
   * Create moon phase column
   */
  createMoonPhaseColumn(interval) {
    const moonPhaseDiv = document.createElement('div');
    moonPhaseDiv.className = 'timeline-moon-phase';
    
    if (interval.moonPhase) {
      const moonVisual = this.createMoonPhaseVisual(interval.moonPhase);
      moonPhaseDiv.appendChild(moonVisual);
      
      const moonText = document.createElement('div');
      moonText.textContent = `${interval.moonPhase.illuminationPercent}%`;
      
      // Gray out for empty days
      if (interval.isEmpty) {
        moonText.style.color = '#999';
        moonText.style.fontSize = '8px';
        moonVisual.style.opacity = '0.5';
      }
      
      moonPhaseDiv.appendChild(moonText);
    } else {
      moonPhaseDiv.innerHTML = '<div style="color: #ccc; font-size: 8px;">—</div>';
    }
    
    return moonPhaseDiv;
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