/**
 * Calculation Engine - Handles dark sky interval calculations with moon phases
 */

class CalculationEngine {
  constructor() {
    this.DAYS = 40;
    this.STEP_MIN = 5;
    this.REFINE_MS = 1 * 60 * 1000;
  }

  /**
   * Main calculation function with New Moon Rule and custom start date
   */
  async calculateIntervalsWithNewMoonRule(sunThreshold = -18, lat = 42.550639, lon = -72.876444, startDate = null) {
    const { DateTime } = luxon;

    // Timezone lookup
    const tzJson = await fetch(`https://timezone.bertold.org/timezone?lat=${lat}&lon=${lon}`)
                    .then(r => r.json());
    const tz = tzJson.Zones?.[0]?.TimezoneId;
    if (!tz) throw new Error("Timezone lookup failed");

    // Use custom start date or current date
    const now = startDate ? 
      DateTime.fromJSDate(startDate).setZone(tz) : 
      DateTime.now().setZone(tz);
    const night0 = now.startOf("day").set({ hour:16, minute:0, second:0, millisecond:0 });

    // Build intervals with NEW MOON RULE
    const intervals = [];
    let totalDarkHours = 0;
    let longestInterval = 0;
    let shortestInterval = Infinity;

    console.group(`Enhanced calculation with NEW MOON RULE (Sun threshold: ${sunThreshold}°)`);
    
    for (let d = 0; d < this.DAYS; d++) {
      const dayStart = night0.plus({ days: d });
      const label = dayStart.toFormat("ccc MMM dd");
      
      // Get moon phase for midnight of this day
      const midnightDate = dayStart.set({ hour: 0, minute: 0, second: 0 }).toJSDate();
      const moonPhase = getMoonPhase(midnightDate);
      
      // NEW MOON RULE: If moon illumination <= 2%, ignore moon position
      const isNewMoon = moonPhase.illuminationPercent <= 2;
      
      // Sample from 4 PM to 11 AM (19 hours)
      const samples = [];
      for (let m = 0; m <= 19 * 60; m += this.STEP_MIN) {
        const dt = dayStart.plus({ minutes: m }).toJSDate();
        const sun = getSunAltitude(dt, lat, lon);
        const moon = getMoonAltitude(dt, lat, lon);
        
        // Apply NEW MOON RULE: if new moon, only check sun altitude
        const dark = isNewMoon ? 
          (sun < sunThreshold) : 
          (sun < sunThreshold && moon < 0);
        
        samples.push({ dt, sun, moon, dark, isNewMoon });
      }

      // Find crossings
      const crossings = this.findCrossings(samples, sunThreshold, lat, lon);
      
      const fmt = dt => DateTime.fromJSDate(dt).setZone(tz).toFormat("h:mm a");
      const newMoonNote = isNewMoon ? ` | NEW MOON RULE: Moon ignored (${moonPhase.illuminationPercent}%)` : '';
      console.log(`${label} → Sun↓ ${crossings.sunDown} (${sunThreshold}°), Sun↑ ${crossings.sunUp} (${sunThreshold}°), Moon↓ ${crossings.moonSet}, Moon↑ ${crossings.moonRise} | Phase: ${moonPhase.phaseName} (${moonPhase.illuminationPercent}%)${newMoonNote}`);

      // Find dark intervals
      const darkIntervals = this.findDarkIntervals(samples, sunThreshold, isNewMoon, lat, lon);
      
      darkIntervals.forEach(({ startJS, endJS }) => {
        const startDT = DateTime.fromJSDate(startJS).setZone(tz);
        const endDT = DateTime.fromJSDate(endJS).setZone(tz);
        const duration = endDT.diff(startDT, 'hours').hours;
        
        totalDarkHours += duration;
        longestInterval = Math.max(longestInterval, duration);
        shortestInterval = Math.min(shortestInterval, duration);

        intervals.push({
          dayLabel: dayStart.toFormat("MMM dd"),
          yIndex: d,
          startDT: startDT,
          endDT: endDT,
          duration: duration,
          moonPhase: {
            ...moonPhase,
            newMoonRule: isNewMoon // Add flag to track when rule was applied
          }
        });
      });
    }
    console.groupEnd();

    // Convert to numeric offsets
    intervals.forEach(iv => {
      const baseMs = night0.plus({ days: iv.yIndex }).toJSDate().valueOf();
      iv.x0 = (iv.startDT.toJSDate().valueOf() - baseMs) / (3600*1000);
      iv.x1 = (iv.endDT.toJSDate().valueOf() - baseMs) / (3600*1000);
    });

    return {
      intervals,
      totalDarkHours,
      longestInterval,
      shortestInterval: shortestInterval === Infinity ? 0 : shortestInterval,
      sunThreshold,
      newMoonRuleCount: intervals.filter(iv => iv.moonPhase?.newMoonRule).length
    };
  }

  /**
   * Binary refinement helper
   */
  refine(getAlt, target, a, b, dir) {
    let lo = a, hi = b;
    while (hi - lo > this.REFINE_MS) {
      const mid = new Date((lo.valueOf() + hi.valueOf()) / 2);
      const alt = getAlt(mid);
      if ((alt < target && dir === "down") || (alt > target && dir === "up")) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  /**
   * Find sun and moon crossings
   */
  findCrossings(samples, sunThreshold, lat, lon) {
    const { DateTime } = luxon;
    
    let sdI=-1, suI=-1, msI=-1, mrI=-1;
    for (let i = 1; i < samples.length; i++) {
      if (sdI<0 && samples[i-1].sun > sunThreshold && samples[i].sun <= sunThreshold) sdI = i;
      if (suI<0 && samples[i-1].sun < sunThreshold && samples[i].sun >= sunThreshold) suI = i;
      if (msI<0 && samples[i-1].moon > 0 && samples[i].moon <= 0) msI = i;
      if (mrI<0 && samples[i-1].moon < 0 && samples[i].moon >= 0) mrI = i;
    }

    const fmt = dt => DateTime.fromJSDate(dt).setZone('local').toFormat("h:mm a");
    
    return {
      sunDown: sdI<0 ? "(none)" : fmt(this.refine(
        d=>getSunAltitude(d,lat,lon), sunThreshold,
        samples[sdI-1].dt, samples[sdI].dt, "down")),
      sunUp: suI<0 ? "(none)" : fmt(this.refine(
        d=>getSunAltitude(d,lat,lon), sunThreshold,
        samples[suI-1].dt, samples[suI].dt, "up")),
      moonSet: msI<0 ? "(none)" : fmt(this.refine(
        d=>getMoonAltitude(d,lat,lon), 0,
        samples[msI-1].dt, samples[msI].dt, "down")),
      moonRise: mrI<0 ? "(none)" : fmt(this.refine(
        d=>getMoonAltitude(d,lat,lon), 0,
        samples[mrI-1].dt, samples[mrI].dt, "up"))
    };
  }

  /**
   * Find dark intervals in samples
   */
  findDarkIntervals(samples, sunThreshold, isNewMoon, lat, lon) {
    const intervals = [];
    
    for (let i = 1; i < samples.length; i++) {
      if (!samples[i-1].dark && samples[i].dark) {
        // Start of dark interval
        let a = samples[i-1].dt, b = samples[i].dt;
        const startJS = this.refine(
          d => {
            const sunAlt = getSunAltitude(d, lat, lon);
            const moonAlt = getMoonAltitude(d, lat, lon);
            
            // Apply NEW MOON RULE in refinement
            const isDark = isNewMoon ? 
              (sunAlt < sunThreshold) : 
              (sunAlt < sunThreshold && moonAlt < 0);
            
            return isDark ? sunThreshold - 1 : sunThreshold + 1;
          },
          sunThreshold, a, b, "down"
        );

        // Find end of dark interval
        let j = i + 1;
        while (j < samples.length && samples[j].dark) {
          j++;
        }
        
        let endJS;
        if (j < samples.length) {
          a = samples[j-1].dt; 
          b = samples[j].dt;
          endJS = this.refine(
            d => {
              const sunAlt = getSunAltitude(d, lat, lon);
              const moonAlt = getMoonAltitude(d, lat, lon);
              
              // Apply NEW MOON RULE in refinement
              const isLight = isNewMoon ? 
                (sunAlt > sunThreshold) : 
                (sunAlt > sunThreshold || moonAlt > 0);
              
              return isLight ? sunThreshold + 1 : sunThreshold - 1;
            },
            sunThreshold, a, b, "up"
          );
        } else {
          endJS = samples[samples.length-1].dt;
        }

        intervals.push({ startJS, endJS });
        break; // Only find first interval per night
      }
    }
    
    return intervals;
  }

  /**
   * Add empty days between intervals for visualization
   */
  addEmptyDays(data) {
    if (!data.intervals || data.intervals.length === 0) return data;
    
    const { DateTime } = luxon;
    const intervals = [...data.intervals];
    const allDays = [];
    
    // Adjust intervals that start after midnight to be labeled as the previous night
    const adjustedIntervals = intervals.map(interval => {
      // If interval starts between midnight and 6 AM, consider it part of the previous night
      if (interval.startDT.hour >= 0 && interval.startDT.hour < 6) {
        const previousNight = interval.startDT.minus({ days: 1 });
        return {
          ...interval,
          dayLabel: previousNight.toFormat("MMM dd"),
          displayDate: previousNight.startOf('day'), // Date to use for positioning/sorting
          actualStartDT: interval.startDT, // Keep original for calculations
          actualEndDT: interval.endDT
        };
      }
      return {
        ...interval,
        displayDate: interval.startDT.startOf('day'),
        actualStartDT: interval.startDT,
        actualEndDT: interval.endDT
      };
    });
    
    // Get the date range based on display dates - NO EXTRA DAYS AT THE END
    const firstIntervalDay = adjustedIntervals[0].displayDate;
    const lastIntervalDay = adjustedIntervals[adjustedIntervals.length - 1].displayDate;
    
    // Start 3 days before the first interval, but STOP at the last interval day
    const firstDay = firstIntervalDay.minus({ days: 3 });
    const lastDay = lastIntervalDay; // Don't add extra days at the end
    
    // Create a map of existing intervals by display date
    const intervalsByDate = new Map();
    adjustedIntervals.forEach(interval => {
      const dateKey = interval.displayDate.toISODate();
      intervalsByDate.set(dateKey, interval);
    });
    
    // Generate all days in the range
    let currentDay = firstDay;
    let yIndex = 0;
    
    while (currentDay <= lastDay) {
      const dateKey = currentDay.toISODate();
      const dayLabel = currentDay.toFormat("MMM dd");
      
      if (intervalsByDate.has(dateKey)) {
        // Add the existing interval with corrected yIndex
        const existingInterval = intervalsByDate.get(dateKey);
        allDays.push({
          ...existingInterval,
          startDT: existingInterval.actualStartDT, // Use actual times for calculations
          endDT: existingInterval.actualEndDT,
          yIndex: yIndex
        });
      } else {
        // Create an empty day entry WITH MOON PHASE
        const emptyDayEntry = {
          dayLabel: dayLabel,
          startDT: currentDay,
          endDT: currentDay,
          duration: 0,
          isEmpty: true,
          yIndex: yIndex
        };
        
        // Calculate moon phase for this empty day (at midnight)
        try {
          const moonPhase = getMoonPhase(currentDay.toJSDate());
          emptyDayEntry.moonPhase = moonPhase;
        } catch (error) {
          console.warn(`Could not calculate moon phase for ${dayLabel}:`, error);
          // Leave moonPhase undefined if calculation fails
        }
        
        allDays.push(emptyDayEntry);
      }
      
      currentDay = currentDay.plus({ days: 1 });
      yIndex++;
    }
    
    console.log(`Generated ${allDays.length} days (${allDays.filter(d => !d.isEmpty).length} with intervals, ${allDays.filter(d => d.isEmpty).length} empty)`);
    console.log('Date range:', firstDay.toFormat('MMM dd'), 'to', lastDay.toFormat('MMM dd'));
    
    return {
      ...data,
      intervals: allDays,
      totalEmptyDays: allDays.filter(d => d.isEmpty).length
    };
  }
}