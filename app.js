// ================================
// Weather App - Main JavaScript
// ================================

// API Configuration
const API_KEY = 'c79c2fbbefad43986318743dd0d80c89'; // Replace with your OpenWeatherMap API key
const BASE_URL = 'https://api.openweathermap.org/data/2.5';
const GEO_URL = 'https://api.openweathermap.org/geo/1.0';

// DOM Elements
const elements = {
    locationInput: document.getElementById('locationInput'),
    searchBtn: document.getElementById('searchBtn'),
    locationBtn: document.getElementById('locationBtn'),
    loadingSection: document.getElementById('loadingSection'),
    errorSection: document.getElementById('errorSection'),
    weatherSection: document.getElementById('weatherSection'),
    errorMessage: document.getElementById('errorMessage'),
    retryBtn: document.getElementById('retryBtn'),
    currentTime: document.getElementById('currentTime'),

    // Weather display elements
    cityName: document.getElementById('cityName'),
    countryName: document.getElementById('countryName'),
    weatherDate: document.getElementById('weatherDate'),
    weatherIcon: document.getElementById('weatherIcon'),
    temperature: document.getElementById('temperature'),
    tempHigh: document.getElementById('tempHigh'),
    tempLow: document.getElementById('tempLow'),
    weatherCondition: document.getElementById('weatherCondition'),
    feelsLike: document.getElementById('feelsLike'),
    humidity: document.getElementById('humidity'),
    windSpeed: document.getElementById('windSpeed'),
    pressure: document.getElementById('pressure'),
    visibility: document.getElementById('visibility'),
    sunrise: document.getElementById('sunrise'),
    sunset: document.getElementById('sunset'),
    forecastContainer: document.getElementById('forecastContainer'),

    // AQI elements
    aqiValue: document.getElementById('aqiValue'),
    aqiLabel: document.getElementById('aqiLabel'),
    aqiIndicator: document.getElementById('aqiIndicator')
};

// State
let currentLocation = null;
let lastSearchedCity = '';

// ================================
// Event Listeners
// ================================

document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
});

function initializeApp() {
    // Update time every second
    updateCurrentTime();
    setInterval(updateCurrentTime, 1000);

    // Search event listeners
    elements.searchBtn.addEventListener('click', handleSearch);
    elements.locationInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });

    // Location button
    elements.locationBtn.addEventListener('click', handleGeolocation);

    // Retry button
    elements.retryBtn.addEventListener('click', handleRetry);

    // Try to get user's location on load
    tryAutoLocation();
}

// ================================
// Time Functions
// ================================

function updateCurrentTime() {
    const now = new Date();
    const options = {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    };
    elements.currentTime.textContent = now.toLocaleDateString('en-US', options);
}

// ================================
// Location & Search Handlers
// ================================

async function handleSearch() {
    const city = elements.locationInput.value.trim();
    if (!city) {
        showError('Please enter a city name');
        return;
    }
    lastSearchedCity = city;
    await fetchWeatherByCity(city);
}

async function handleGeolocation() {
    if (!navigator.geolocation) {
        showError('Geolocation is not supported by your browser');
        return;
    }

    showLoading();

    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const { latitude, longitude } = position.coords;
            currentLocation = { lat: latitude, lon: longitude };
            await fetchWeatherByCoords(latitude, longitude);
        },
        (error) => {
            let message = 'Unable to get your location';
            switch (error.code) {
                case error.PERMISSION_DENIED:
                    message = 'Location access denied. Please enable location permissions.';
                    break;
                case error.POSITION_UNAVAILABLE:
                    message = 'Location information unavailable';
                    break;
                case error.TIMEOUT:
                    message = 'Location request timed out';
                    break;
            }
            showError(message);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
}

function handleRetry() {
    if (currentLocation) {
        fetchWeatherByCoords(currentLocation.lat, currentLocation.lon);
    } else if (lastSearchedCity) {
        fetchWeatherByCity(lastSearchedCity);
    } else {
        hideError();
    }
}

function tryAutoLocation() {
    // Attempt to get location automatically on page load
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const { latitude, longitude } = position.coords;
                currentLocation = { lat: latitude, lon: longitude };
                await fetchWeatherByCoords(latitude, longitude);
            },
            () => {
                // Silent fail - user can manually search
                console.log('Auto-location failed, waiting for user input');
            },
            { enableHighAccuracy: false, timeout: 5000, maximumAge: 300000 }
        );
    }
}

// ================================
// API Functions
// ================================

async function fetchWeatherByCity(city) {
    showLoading();

    try {
        // Get coordinates from city name
        const geoResponse = await fetch(
            `${GEO_URL}/direct?q=${encodeURIComponent(city)}&limit=1&appid=${API_KEY}`
        );

        if (!geoResponse.ok) throw new Error('City not found');

        const geoData = await geoResponse.json();

        if (!geoData.length) {
            throw new Error(`City "${city}" not found. Please check the spelling.`);
        }

        const { lat, lon } = geoData[0];
        currentLocation = { lat, lon };

        await fetchWeatherByCoords(lat, lon);

    } catch (error) {
        showError(error.message || 'Failed to fetch weather data');
    }
}

async function fetchWeatherByCoords(lat, lon) {
    showLoading();

    try {
        // Fetch current weather and forecast first
        const [weatherResponse, forecastResponse] = await Promise.all([
            fetch(`${BASE_URL}/weather?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`),
            fetch(`${BASE_URL}/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`)
        ]);

        // Check for 401 Unauthorized - API key issue
        if (weatherResponse.status === 401 || forecastResponse.status === 401) {
            throw new Error('API Key Error: Your API key may not be activated yet. New OpenWeatherMap API keys can take up to 2 hours to become active. Please wait and try again.');
        }

        if (!weatherResponse.ok) {
            const errorData = await weatherResponse.json().catch(() => ({}));
            throw new Error(errorData.message || 'Failed to fetch weather data');
        }
        if (!forecastResponse.ok) {
            const errorData = await forecastResponse.json().catch(() => ({}));
            throw new Error(errorData.message || 'Failed to fetch forecast data');
        }

        const weatherData = await weatherResponse.json();
        const forecastData = await forecastResponse.json();

        // Try to fetch AQI separately (optional - don't fail if it doesn't work)
        let aqiData = null;
        try {
            const aqiResponse = await fetch(`${BASE_URL}/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`);
            if (aqiResponse.ok) {
                aqiData = await aqiResponse.json();
            }
        } catch (aqiError) {
            console.warn('AQI data unavailable:', aqiError);
        }

        displayWeather(weatherData, forecastData, aqiData);
        showWeather();

    } catch (error) {
        console.error('Weather fetch error:', error);
        showError(error.message || 'Failed to fetch weather data. Please try again.');
    }
}

// ================================
// Display Functions
// ================================

function displayWeather(weather, forecast, aqi) {
    // Location info
    elements.cityName.textContent = weather.name;
    elements.countryName.textContent = getCountryName(weather.sys.country);
    elements.weatherDate.textContent = formatDate(new Date());

    // Weather icon
    const iconCode = weather.weather[0].icon;
    elements.weatherIcon.src = `https://openweathermap.org/img/wn/${iconCode}@4x.png`;
    elements.weatherIcon.alt = weather.weather[0].description;

    // Temperature
    elements.temperature.textContent = Math.round(weather.main.temp);
    elements.tempHigh.textContent = `H: ${Math.round(weather.main.temp_max)}°`;
    elements.tempLow.textContent = `L: ${Math.round(weather.main.temp_min)}°`;
    elements.weatherCondition.textContent = weather.weather[0].description;
    elements.feelsLike.textContent = `Feels like ${Math.round(weather.main.feels_like)}°C`;

    // Weather details
    elements.humidity.textContent = `${weather.main.humidity}%`;
    elements.windSpeed.textContent = `${Math.round(weather.wind.speed * 3.6)} km/h`;
    elements.pressure.textContent = `${weather.main.pressure} hPa`;
    elements.visibility.textContent = `${(weather.visibility / 1000).toFixed(1)} km`;
    elements.sunrise.textContent = formatTime(weather.sys.sunrise, weather.timezone);
    elements.sunset.textContent = formatTime(weather.sys.sunset, weather.timezone);

    // Forecast
    displayForecast(forecast);

    // Air Quality
    if (aqi && aqi.list && aqi.list.length > 0) {
        displayAQI(aqi.list[0].main.aqi);
    }

    // Update background based on weather
    updateBackground(weather.weather[0].main, iconCode);
}

function displayForecast(forecast) {
    // Get daily forecasts (one per day at noon)
    const dailyForecasts = [];
    const seenDates = new Set();

    forecast.list.forEach(item => {
        const date = new Date(item.dt * 1000);
        const dateKey = date.toDateString();

        // Skip today
        if (dateKey === new Date().toDateString()) return;

        // Take the first entry for each day (or noon entry)
        if (!seenDates.has(dateKey) && dailyForecasts.length < 5) {
            seenDates.add(dateKey);
            dailyForecasts.push(item);
        }
    });

    elements.forecastContainer.innerHTML = dailyForecasts.map(day => {
        const date = new Date(day.dt * 1000);
        const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
        const iconCode = day.weather[0].icon;

        return `
            <div class="forecast-card">
                <div class="forecast-day">${dayName}</div>
                <img class="forecast-icon" 
                     src="https://openweathermap.org/img/wn/${iconCode}@2x.png" 
                     alt="${day.weather[0].description}">
                <div class="forecast-temp">
                    <span class="forecast-high">${Math.round(day.main.temp_max)}°</span>
                    <span class="forecast-low">${Math.round(day.main.temp_min)}°</span>
                </div>
            </div>
        `;
    }).join('');
}

function displayAQI(aqiValue) {
    const aqiLabels = ['', 'Good', 'Fair', 'Moderate', 'Poor', 'Very Poor'];
    const aqiColors = ['', '#4ade80', '#a3e635', '#fbbf24', '#fb923c', '#ef4444'];

    elements.aqiValue.textContent = aqiValue;
    elements.aqiLabel.textContent = aqiLabels[aqiValue] || 'Unknown';
    elements.aqiLabel.style.color = aqiColors[aqiValue] || 'inherit';

    // Position indicator (AQI ranges from 1-5)
    const position = ((aqiValue - 1) / 4) * 100;
    elements.aqiIndicator.style.left = `${Math.min(Math.max(position, 0), 100)}%`;
}

function updateBackground(condition, iconCode) {
    const isNight = iconCode.includes('n');
    const orbs = document.querySelectorAll('.floating-orb');

    // Update orb colors based on weather condition
    const colorSchemes = {
        'Clear': isNight
            ? ['#1a1a4e', '#2d1b69', '#0d0d2b']
            : ['#fcd34d', '#f97316', '#ea580c'],
        'Clouds': ['#64748b', '#475569', '#334155'],
        'Rain': ['#3b82f6', '#1d4ed8', '#1e40af'],
        'Drizzle': ['#60a5fa', '#3b82f6', '#2563eb'],
        'Thunderstorm': ['#6366f1', '#4f46e5', '#4338ca'],
        'Snow': ['#e0f2fe', '#bae6fd', '#7dd3fc'],
        'Mist': ['#94a3b8', '#64748b', '#475569'],
        'Fog': ['#94a3b8', '#64748b', '#475569'],
        'Haze': ['#fbbf24', '#f59e0b', '#d97706']
    };

    const colors = colorSchemes[condition] || colorSchemes['Clear'];

    orbs.forEach((orb, index) => {
        orb.style.background = colors[index] || colors[0];
    });
}

// ================================
// Utility Functions
// ================================

function formatDate(date) {
    return date.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

function formatTime(timestamp, timezoneOffset) {
    const date = new Date((timestamp + timezoneOffset) * 1000);
    return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'UTC'
    });
}

function getCountryName(code) {
    try {
        const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
        return regionNames.of(code);
    } catch {
        return code;
    }
}

// ================================
// UI State Functions
// ================================

function showLoading() {
    elements.loadingSection.classList.add('active');
    elements.errorSection.classList.remove('active');
    elements.weatherSection.classList.remove('active');
}

function showError(message) {
    elements.loadingSection.classList.remove('active');
    elements.errorSection.classList.add('active');
    elements.weatherSection.classList.remove('active');
    elements.errorMessage.textContent = message;
}

function hideError() {
    elements.errorSection.classList.remove('active');
}

function showWeather() {
    elements.loadingSection.classList.remove('active');
    elements.errorSection.classList.remove('active');
    elements.weatherSection.classList.add('active');
}

// ================================
// Demo Mode (for testing without API key)
// ================================

function loadDemoData() {
    const demoWeather = {
        name: 'London',
        sys: { country: 'GB', sunrise: 1706508000, sunset: 1706540400 },
        main: {
            temp: 12,
            feels_like: 10,
            temp_min: 8,
            temp_max: 14,
            humidity: 75,
            pressure: 1015
        },
        weather: [{ main: 'Clouds', description: 'scattered clouds', icon: '03d' }],
        wind: { speed: 5.2 },
        visibility: 10000,
        timezone: 0
    };

    const demoForecast = {
        list: Array.from({ length: 40 }, (_, i) => ({
            dt: Date.now() / 1000 + i * 10800,
            main: { temp_min: 6 + Math.random() * 4, temp_max: 12 + Math.random() * 5 },
            weather: [{ description: 'clouds', icon: '03d' }]
        }))
    };

    const demoAqi = { list: [{ main: { aqi: 2 } }] };

    displayWeather(demoWeather, demoForecast, demoAqi);
    showWeather();
}

// Uncomment the line below to test with demo data:
// document.addEventListener('DOMContentLoaded', () => setTimeout(loadDemoData, 1000));
