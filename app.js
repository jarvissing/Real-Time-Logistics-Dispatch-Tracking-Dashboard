// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp, getDocs, query, orderBy, limit, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBBtvoDdNFer1eY-KWtlQhDySBCNT764iI",
  authDomain: "online-dashboard-359ec.firebaseapp.com",
  projectId: "online-dashboard-359ec",
  storageBucket: "online-dashboard-359ec.firebasestorage.app",
  messagingSenderId: "267502849138",
  appId: "1:267502849138:web:f651447f5ea6fcd05b86eb"
};
// Initialize Firebase
const app = initializeApp(firebaseConfig);

// THIS IS THE MISSING LINE: It turns on the database and names it 'db'
const db = getFirestore(app);
// --- 1. DYNAMIC DRIVER ROSTER ---
async function loadDrivers() {
    const driverSelect = document.getElementById('driver-select');
    const driversSnapshot = await getDocs(collection(db, "drivers"));
    
    if (!driversSnapshot.empty) {
        driverSelect.innerHTML = ""; // Clear the "-- Loading Roster --" text
        
        driversSnapshot.forEach((doc) => {
            const option = document.createElement("option");
            option.value = doc.id;
            option.text = doc.data().name;
            driverSelect.appendChild(option);
        });
    }
}
loadDrivers(); // Run this immediately when the page loads


// --- 2. REAL-TIME HISTORY TABLE ---
const historyBody = document.getElementById('history-body');

// Ask Firebase for the 5 most recent deliveries, sorted newest to oldest
const recentDeliveriesQuery = query(collection(db, "deliveries"), orderBy("timestamp", "desc"), limit(5));

// onSnapshot is a live listener. It updates the table automatically without refreshing!
onSnapshot(recentDeliveriesQuery, (snapshot) => {
    historyBody.innerHTML = ""; // Clear out the old table rows
    
    if (snapshot.empty) {
        historyBody.innerHTML = "<tr><td colspan='4'>No recent deliveries found.</td></tr>";
        return;
    }

    snapshot.forEach((doc) => {
        const data = doc.data();
        
        // Safety check: Firebase takes a fraction of a second to stamp the time
        let timeString = "Processing...";
        if (data.timestamp) {
            const date = data.timestamp.toDate();
            // Format to a readable clock time (e.g., "4:30 PM")
            timeString = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }

        // Build the HTML row and inject it into the table
        const row = `
            <tr>
                <td>${data.driver}</td>
                <td>${data.route}</td>
                <td style="color: #10b981; font-weight: bold;">${data.status}</td>
                <td>${timeString}</td>
            </tr>
        `;
        historyBody.innerHTML += row;
    });
});




// 1. Initialize the Map
// 'map' corresponds to the <div id="map"> in your HTML.
// Coordinates are set for Fredericton, NB [Latitude, Longitude].
// '13' is the initial zoom level (higher number = zoomed in closer).
const map = L.map('map').setView([45.9636, -66.6431], 13);

// 2. Add the Base Map Tiles
// Leaflet provides the logic, but it needs images (tiles) to show the actual streets.
// We are using OpenStreetMap, which is the free, open-source industry standard.
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap contributors'
}).addTo(map);

// 3. Add a Starting Marker (The "Hub")
// Let's drop a pin to represent your primary dispatch location (Warehouse A).
const hubMarker = L.marker([45.96, -66.62]).addTo(map);

// Add a tiny popup box to the marker so it looks official
hubMarker.bindPopup("<b>Warehouse A</b><br>Fredericton Main Hub").openPopup();

console.log("Map initialized successfully!");
// 4. Define Our Logistics Locations (Fredericton Coordinates)
// These match the 'value' attributes in your HTML dropdowns
const locationData = {
    warehouse_a: [45.96, -66.62],     // Main Hub
    port_terminal: [45.9515, -66.6021],   // East end
    downtown_hub: [45.9610, -66.6435],    // Downtown center
    suburb_depot: [45.9224, -66.6712]     // South-west routing
};

// 5. Setup the Routing Logic
// 5. Setup the Routing & Animation Logic
let routingControl = null; // Holds the active route
let truckMarker = null;    // Holds our moving truck
let animationTimer = null; // Controls the speed of the truck

document.getElementById('dispatch-btn').addEventListener('click', function() {
    
    const startLocation = document.getElementById('start-location').value;
    const endLocation = document.getElementById('end-location').value;

    const startCoords = locationData[startLocation];
    const endCoords = locationData[endLocation];

    // Clear existing route, truck, and animation if they exist
    if (routingControl !== null) { map.removeControl(routingControl); }
    if (truckMarker !== null) { map.removeLayer(truckMarker); }
    if (animationTimer !== null) { clearInterval(animationTimer); }

    // Draw the new route
    routingControl = L.Routing.control({
        waypoints: [
            L.latLng(startCoords[0], startCoords[1]),
            L.latLng(endCoords[0], endCoords[1])
        ],
        routeWhileDragging: false,
        addWaypoints: false,
        show: false 
    }).addTo(map);

    // 6. THE ANIMATION LOGIC
    // Listen for the moment Leaflet finishes calculating the route
    routingControl.on('routesfound', function(e){
        
        // Extract the array of GPS coordinates that make up the line
        const routeCoordinates = e.routes[0].coordinates;
        
        // Create the truck marker and place it at the very first coordinate
        truckMarker = L.marker([routeCoordinates[0].lat, routeCoordinates[0].lng]).addTo(map);
        
        // Bind a popup so we know it's a live delivery
        truckMarker.bindPopup("<b>Status:</b> In Transit").openPopup();
    
        let i = 0; // Our current position in the coordinate array
    
        // Move the truck every 50 milliseconds (lower number = faster truck)
      // Move the truck every 50 milliseconds (lower number = faster truck)
       // We reached the destination! Stop the timer.
                clearInterval(animationTimer);
                
                let finalStatus = ""; // Create a variable to hold our status

                // 1. Determine the status based on destination
                if (endLocation === 'warehouse_a') {
                    finalStatus = "Returned to Base";
                    truckMarker.bindPopup(`<b>Status:</b> ${finalStatus}`).openPopup();
                    console.log("Truck returned to base.");
                } else {
                    finalStatus = "Delivered";
                    truckMarker.bindPopup(`<b>Status:</b> ${finalStatus}!`).openPopup();
                    console.log("Delivery completed!");
                }
                
                // 2. Save to Firebase EVERY time, using the status we just set
                const driverName = document.getElementById('driver-select').options[document.getElementById('driver-select').selectedIndex].text;

                addDoc(collection(db, "deliveries"), {
                    driver: driverName,
                    route: `${startLocation} to ${endLocation}`,
                    status: finalStatus, // Uses either "Returned to Base" or "Delivered"
                    timestamp: serverTimestamp()
                }).then(() => {
                    console.log("✅ Trip log securely saved to Firebase!");
                }).catch((error) => {
                    console.error("❌ Error saving log: ", error);
                });
    

            
        }, 50); // 50ms animation frame rate
  }); 


