# IoT Speed Monitoring Dashboard

An enterprise-grade, real-time IoT speed monitoring dashboard built with HTML, CSS, and Vanilla JavaScript. It visualizes data coming from an ESP32 edge device via a Google Sheets Apps Script API.

![Dashboard Preview](https://via.placeholder.com/800x400.png?text=IoT+Speed+Monitoring+Dashboard)

## 🚀 Features

- **Real-Time Speed Feed**: Displays the live current speed synced from your edge device.
- **Dynamic Speed Visualizer**: Features a smooth track animation where the vehicle icon adjusts its shape (Bicycle 🚲, Car 🚗, Airplane ✈️), bounce speed, and badge color based on your current speed tier.
- **Historical Analysis**: Integrated highly-responsive Chart.js line graph and a detailed data log table.
- **Premium Aesthetics**: Engineered with BEM structure CSS, leveraging CSS Variables, Glassmorphism, and meticulously designed micro-interactions (staggered entries, Lenis smooth scrolling, GSAP scroll triggers).
- **Graceful Error Handling**: Handles network drops, API issues, and empty datasets cleanly, including built-in offline timeout logic and skeleton loaders during fetch states.
- **Mock Demo Mode**: Easily test the interface locally by setting `DEMO_MODE: true` in `script.js`.

## 🛠️ Stack

- HTML5
- Vanilla CSS3 (Custom Variables, CSS Animations, BEM)
- Vanilla JavaScript (ES6 Modules/IIFE)
- [Chart.js](https://www.chartjs.org/)
- [GSAP](https://gsap.com/) & ScrollTrigger
- [Lenis](https://lenis.studiofreight.com/) Smooth Scroll

## ⚙️ Setup & Local Development

1. **Clone the repository:**

   ```bash
   git clone https://github.com/budurusreemohanesh-cmyk/Speed-Sensor.git
   cd Speed-Sensor
   ```

2. **Run a local server:**
   Because the dashboard fetches data using JavaScript `fetch()`, you should run it over an HTTP server instead of directly opening the file to avoid CORS blocks. You can use any static server, such as Node's `serve`:
   ```bash
   npx serve -l 8080
   ```
   Navigate to `http://localhost:8080` in your browser.

## 🔗 Connecting to Your ESP32 / Backend

By default, the application is set up to pull from a Google Apps Script deployment URL.

1. Open `script.js` directly.
2. Locate the `CONFIG` block:
   ```javascript
   const CONFIG = Object.freeze({
     API_URL: "https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec",
     DEMO_MODE: false,
     // ...
   });
   ```
3. Swap the `API_URL` with your exact backend or Web App script publishing URL.
4. Ensure your backend returns the expected JSON structure:
   ```json
   [
     { "date": "10/25/2023", "time": "14:22:10", "speed": "12.5" },
     { "date": "10/25/2023", "time": "14:22:15", "speed": "18.2" }
   ]
   ```

## 📝 License

Distributed under the MIT License. See `LICENSE` for more information.
