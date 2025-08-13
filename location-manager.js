/**
 * Location Manager - Handles geolocation, coordinate validation, and map interactions
 */

class LocationManager {
  constructor() {
    this.leafletMap = null;
    this.currentMarker = null;
    this.init();
  }

  init() {
    // Initialize map event handlers
    this.setupMapEventListeners();
  }

  /**
   * Get coordinates from input fields with validation
   */
  getCoordinates() {
    const lat = parseFloat(document.getElementById('latitude').value);
    const lon = parseFloat(document.getElementById('longitude').value);
    
    if (isNaN(lat) || isNaN(lon)) {
      throw new Error('Please enter valid coordinates');
    }
    if (lat < -90 || lat > 90) {
      throw new Error('Latitude must be between -90 and 90');
    }
    if (lon < -180 || lon > 180) {
      throw new Error('Longitude must be between -180 and 180');
    }
    
    return { lat, lon };
  }

  /**
   * Detect user's location using browser geolocation
   */
  detectLocation() {
    const detectBtn = document.getElementById('detectLocationBtn');
    detectBtn.disabled = true;
    detectBtn.textContent = '📍 Detecting...';
    
    if (!navigator.geolocation) {
      alert('Geolocation not supported');
      this.resetDetectButton();
      return Promise.reject(new Error('Geolocation not supported'));
    }

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude.toFixed(6);
          const lon = position.coords.longitude.toFixed(6);
          
          // Update the input fields
          document.getElementById('latitude').value = lat;
          document.getElementById('longitude').value = lon;
          
          // Update map inputs if modal is open
          if (document.getElementById('mapModal').classList.contains('visible')) {
            document.getElementById('mapLat').value = lat;
            document.getElementById('mapLon').value = lon;
            this.setMapCoordinates();
          }
          
          this.resetDetectButton();
          resolve({ lat: parseFloat(lat), lon: parseFloat(lon) });
        },
        (error) => {
          let errorMsg = 'Location detection failed: ';
          switch(error.code) {
            case error.PERMISSION_DENIED:
              errorMsg += 'Permission denied by user.';
              break;
            case error.POSITION_UNAVAILABLE:
              errorMsg += 'Location information unavailable.';
              break;
            case error.TIMEOUT:
              errorMsg += 'Location request timed out.';
              break;
            default:
              errorMsg += 'Unknown error.';
              break;
          }
          alert(errorMsg);
          this.resetDetectButton();
          reject(new Error(errorMsg));
        }
      );
    });
  }

  resetDetectButton() {
    const detectBtn = document.getElementById('detectLocationBtn');
    detectBtn.disabled = false;
    detectBtn.textContent = '📍 Detect';
  }

  /**
   * Show the interactive map modal
   */
  showMap() {
    const modal = document.getElementById('mapModal');
    const mapContainer = document.getElementById('leafletMap');
    
    // Get current coordinates
    const lat = parseFloat(document.getElementById('latitude').value) || 42.550639;
    const lon = parseFloat(document.getElementById('longitude').value) || -72.876444;
    
    // Update map inputs
    document.getElementById('mapLat').value = lat;
    document.getElementById('mapLon').value = lon;
    
    modal.classList.add('visible');
    document.body.style.overflow = 'hidden';
    
    // Initialize Leaflet map if not already done
    if (!this.leafletMap) {
      this.initializeLeafletMap(lat, lon);
    } else {
      // Map already exists, just update view and coordinates
      this.leafletMap.setView([lat, lon], this.leafletMap.getZoom());
    }
    
    // Update marker
    this.updateMapMarker(lat, lon);
    
    // Invalidate size after modal is shown to fix display issues
    setTimeout(() => {
      if (this.leafletMap) {
        this.leafletMap.invalidateSize();
      }
    }, 100);
    
    console.log('Map shown with coordinates:', lat, lon);
  }

  /**
   * Initialize the Leaflet map
   */
  initializeLeafletMap(lat, lon) {
    this.leafletMap = L.map('leafletMap').setView([lat, lon], 10);
    
    // Add OpenStreetMap tiles
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(this.leafletMap);
    
    // Add click handler to map
    this.leafletMap.on('click', (e) => {
      const clickedLat = e.latlng.lat.toFixed(6);
      const clickedLon = e.latlng.lng.toFixed(6);
      
      // Update coordinate inputs
      document.getElementById('mapLat').value = clickedLat;
      document.getElementById('mapLon').value = clickedLon;
      
      // Update marker position
      this.updateMapMarker(clickedLat, clickedLon);
      
      console.log('Map clicked:', clickedLat, clickedLon);
    });
  }

  /**
   * Update map marker position
   */
  updateMapMarker(lat, lon) {
    if (!this.leafletMap) return;
    
    // Remove existing marker
    if (this.currentMarker) {
      this.leafletMap.removeLayer(this.currentMarker);
    }
    
    // Add new marker
    this.currentMarker = L.marker([lat, lon], {
      draggable: true
    }).addTo(this.leafletMap);
    
    // Add popup with coordinates
    this.currentMarker.bindPopup(`
      <strong>Selected Location</strong><br>
      Latitude: ${lat}<br>
      Longitude: ${lon}<br>
      <small>Click "✓ Use" to apply these coordinates</small>
    `).openPopup();
    
    // Handle marker drag
    this.currentMarker.on('dragend', (e) => {
      const newLat = e.target.getLatLng().lat.toFixed(6);
      const newLon = e.target.getLatLng().lng.toFixed(6);
      
      // Update inputs
      document.getElementById('mapLat').value = newLat;
      document.getElementById('mapLon').value = newLon;
      
      // Update popup
      e.target.setPopupContent(`
        <strong>Selected Location</strong><br>
        Latitude: ${newLat}<br>
        Longitude: ${newLon}<br>
        <small>Click "✓ Use" to apply these coordinates</small>
      `);
      
      console.log('Marker dragged to:', newLat, newLon);
    });
  }

  /**
   * Hide the map modal
   */
  hideMap() {
    const modal = document.getElementById('mapModal');
    modal.classList.remove('visible');
    document.body.style.overflow = '';
  }

  /**
   * Set map coordinates from input fields
   */
  setMapCoordinates() {
    const lat = parseFloat(document.getElementById('mapLat').value);
    const lon = parseFloat(document.getElementById('mapLon').value);
    
    if (isNaN(lat) || isNaN(lon)) {
      alert('Please enter valid coordinates');
      return;
    }
    
    if (lat < -90 || lat > 90) {
      alert('Latitude must be between -90 and 90');
      return;
    }
    
    if (lon < -180 || lon > 180) {
      alert('Longitude must be between -180 and 180');
      return;
    }
    
    // Update map view and marker
    if (this.leafletMap) {
      this.leafletMap.setView([lat, lon], this.leafletMap.getZoom());
      this.updateMapMarker(lat, lon);
    }
    
    console.log('Map updated to:', lat, lon);
  }

  /**
   * Use coordinates from map and close modal
   */
  useMapCoordinates() {
    const lat = parseFloat(document.getElementById('mapLat').value);
    const lon = parseFloat(document.getElementById('mapLon').value);
    
    if (isNaN(lat) || isNaN(lon)) {
      alert('Please enter valid coordinates');
      return;
    }
    
    if (lat < -90 || lat > 90) {
      alert('Latitude must be between -90 and 90');
      return;
    }
    
    if (lon < -180 || lon > 180) {
      alert('Longitude must be between -180 and 180');
      return;
    }
    
    // Update main inputs
    document.getElementById('latitude').value = lat.toFixed(6);
    document.getElementById('longitude').value = lon.toFixed(6);
    
    // Close map
    this.hideMap();
    
    // Trigger recalculation if callback is set
    if (this.onCoordinatesChanged) {
      this.onCoordinatesChanged();
    }
    
    console.log('Using coordinates:', lat, lon);
  }

  /**
   * Setup event listeners for map interactions
   */
  setupMapEventListeners() {
    // Close map on escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.hideMap();
      }
    });

    // Close map on background click
    document.getElementById('mapModal').addEventListener('click', (e) => {
      if (e.target.id === 'mapModal') {
        this.hideMap();
      }
    });

    // Add Enter key support and auto-update for coordinate inputs
    const setupCoordinateInput = (inputId) => {
      const input = document.getElementById(inputId);
      if (!input) return;

      input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          this.setMapCoordinates();
        }
      });
      
      input.addEventListener('input', () => {
        // Auto-update map as user types (with debounce)
        clearTimeout(input.updateTimeout);
        input.updateTimeout = setTimeout(() => {
          const lat = parseFloat(document.getElementById('mapLat').value);
          const lon = parseFloat(document.getElementById('mapLon').value);
          if (!isNaN(lat) && !isNaN(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
            this.setMapCoordinates();
          }
        }, 1000); // Update after 1 second of no typing
      });
    };

    // Setup coordinate inputs after DOM is ready
    setTimeout(() => {
      setupCoordinateInput('mapLat');
      setupCoordinateInput('mapLon');
    }, 100);
  }

  /**
   * Set callback for when coordinates change
   */
  setCoordinatesChangedCallback(callback) {
    this.onCoordinatesChanged = callback;
  }
}

// Global functions for HTML onclick handlers
function hideMap() {
  if (window.locationManager) {
    window.locationManager.hideMap();
  }
}

function setMapCoordinates() {
  if (window.locationManager) {
    window.locationManager.setMapCoordinates();
  }
}

function useMapCoordinates() {
  if (window.locationManager) {
    window.locationManager.useMapCoordinates();
  }
}