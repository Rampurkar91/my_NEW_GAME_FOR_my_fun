# Disaster Rescue Commander — Mumbai Mega City & Multiplayer Edition

A large-scale **3D Open-World Disaster Management, Emergency Vehicle Dispatch, Building Exploration, and Real-Time Online Cooperative Multiplayer** simulation built with **Three.js (WebGL)**, **React 19 + TypeScript**, **Node.js + Express + Socket.IO + SQLite**, and a native **C++17 Simulation, Dijkstra Routing & 900-Level Progression Engine**.

---

## Key Features Implemented

### 1. Massive Mumbai-Inspired Metropolitan Map (560,416 Residential Homes)
- **8,000m × 8,000m continuous 3D world** partitioned into **2,500 streamed chunks (`50 × 50`, `160m × 160m` each)** with **560,416 deterministic residential homes** and **23,400+ commercial/civic properties**.
- **12 Distinct Mumbai Districts**:
  1. **Colaba & Nariman Point** (Financial high-rises, hotels, harbour promenade)
  2. **Marine Drive & Girgaon** (Curved coastal avenue, apartments, parks)
  3. **Bandra-Worli Sea Link & Worli** (Cable-stayed sea bridge & luxury residential towers)
  4. **Dharavi High-Density Zone** (High-density chawls/slum lanes, small houses, workshops)
  5. **Dadar Central Rail Hub** (Suburban railway terminus, multi-track train corridors, markets, bus depot)
  6. **Bandra Kurla Complex (BKC)** (Corporate glass towers, Emergency Command HQ, malls)
  7. **Juhu & Versova Coastal** (Bungalows, shopping malls, hotels, coastal parks)
  8. **Andheri & International Airport** (Airport terminal, highway flyovers, bus station)
  9. **Powai Lake & University Campus** (Freshwater lake, bridges, university, schools & colleges)
  10. **Mithi River & Thane Floodplain** (River crossings, flood-prone neighborhoods, rescue boat docks)
  11. **Chembur & Kurla Industrial Belt** (Factories, chemical refineries, gas storage, warehouses)
  12. **Navi Mumbai Mega Township** (Planned residential towers, super-specialty hospitals, creek bridge)
- **Optimized Streaming**: Uses `THREE.InstancedMesh` batching, bounded chunk residency (`5 × 5` active chunks around the player), LRU cache eviction, and lazy cutaway interior loading for smooth 60 FPS browser performance.

### 2. Interactive Enterable Buildings & Animated Doors
- Walk up to houses, chawls, apartments, shopping malls, bazaar shops, schools, factories, railway stations, and hospitals.
- Press **`F`** (or click **Open/Close Door**) to animate hinged 3D entrance doors.
- Walk directly through open doorways or press **`G`** to enter **cutaway 3D interiors** with collision walls, indoor lighting, furniture, and interactive props (**Gas Shutoff Valves**, **Electrical Breakers**, **Wall Fire Reels**, **Trauma First-Aid Cabinets**) plus trapped indoor patients.

### 3. Advanced 9-Step Patient Triage & Rescue System
- **4 Injury Severity Levels**: `CRITICAL (P1)`, `SEVERE (P2)`, `MODERATE (P3)`, and `MINOR (P4)` with live pulse (BPM), SpO2, diagnosis, and health decay.
- **Full Clinical Loop**: Locate patient → Approach → Inspect Vitals → **`[1]` Airway & O2** → **`[2]` Trauma/Burn Dressing** → **`[3]` Stabilize Vitals** → **`[E]` Pick Up on Stretcher** → Carry outside to Ambulance → **`[E]` Load Patient** → Drive to Hospital ER (`[H]` Green Zone) → **`[E]` Admit Patient** for score, XP, and coins.

### 4. 18 Playable Emergency Vehicles (4 Categories)
- **Medical (4)**: Standard Ambulance, ALS Critical Care Ambulance, Patient Transport Van (4 berths), Mobile Medical Hospital Unit (6 berths + field triage healing aura).
- **Fire Brigade (4)**: Mumbai Fire Engine (2,500L water cannon), Heavy Water Tanker (8,000L deluge), Rescue Fire Tender (Jaws-of-Life + foam), Aerial Ladder Fire Truck (30m high-rise boom).
- **Police & Security (4)**: Police Interceptor Car, Police Tactical Evacuation Van, Armored Emergency Response Vehicle (ERV), Highway Traffic Control Unit.
- **Disaster Response (6)**: Utility Rescue Truck, Heavy-Duty USAR Rescue Rig, Mobile Disaster Command HQ (thermal victim radar), Search & Rescue 4x4 (life-detector sonar), 40-Ton Hydraulic Crane & Recovery Vehicle, Amphibious Flood Rescue Boat (full water & flooded-street navigation).
- Includes sirens (`Q`), emergency strobe lightbars, fuel consumption, hull durability, water tank management, and station refueling/refill bays.

### 5. 12 Dynamic Disaster Scenarios & 112 Central Control Room
- **12 Disaster Types**: Building Fires (dynamic spread), Road Accidents, Suburban Train Accidents, Monsoon Urban Floods, Seismic Earthquakes, Building Collapses, Industrial Factory Blasts, Pressurized Gas Leakage, Hazardous Chemical Spills, Major Multi-Vehicle Pileups, Cyclonic Monsoon Storms, and Mega City Omega Emergencies.
- **112 Central Dispatch Control Room (`Tab`)**: View active emergency calls, inspect **C++17 / AI vehicle squad recommendations**, dispatch autonomous AI emergency units from district stations, track fleet units in real time, and switch direct 3D control to any deployed unit.

### 6. 900 Playable Levels Across 9 Difficulty Stages
- **Levels 1–100**: Basic Rescue Operations
- **Levels 101–200**: Traffic and Road Accidents
- **Levels 201–300**: Fire and Building Rescue
- **Levels 301–400**: Medical Emergency Operations
- **Levels 401–500**: Flood and Water Rescue
- **Levels 501–600**: Earthquake and Building Collapse
- **Levels 601–700**: Industrial and Chemical Disasters
- **Levels 701–800**: Multiple Simultaneous Disasters
- **Levels 801–900**: Mega City Emergency Challenges
- Persisted in **SQLite (`server/data/drc.sqlite`)** + portable JSON Save Export/Import, with 3-Star grading, vehicle milestone unlocks, XP, coins, and achievements.

### 7. Real-Time Online Multiplayer with Unique Room Codes
- Powered by **Socket.IO WebSockets** (`server/src/multiplayer.ts`) — real cross-computer multiplayer, not local-only storage.
- **Host Flow**: Open **Multiplayer (`P`)** → Choose callsign, role, vehicle, level (1–900) & district → Click **Create Room & Generate Join Code** → Share the 6-character code (e.g., `M8K4XP`) with friends → Click **Start Cooperative Mission**.
- **Joining Friend Flow**: Open the website → Click **Online Multiplayer → Join Friend's Code** → Enter the 6-character Room Code → Pick complementary vehicle/role → Play together in real time with synchronized player vehicles/rescuers, shared disasters, shared doors, atomic patient pickup locks, team radio chat, dispatch pings, team scoreboard, and automatic disconnect/reconnect recovery.

---

## Controls

| Action | Keyboard | On-Screen / Touch |
|---|---|---|
| Drive / Walk On Foot | `W A S D` or Arrow Keys | Bottom-right Drive / Steer Pad |
| Brake | `Space` | Rev / Brake button |
| Activate Vehicle Equipment (Water Cannon, Crane, Ladder, Radar, Triage Aura) | `X` or `R` | Equipment button |
| Step Out / Board Vehicle / Carry / Load / Admit at Hospital | `E` | Contextual `[E]` button |
| Open / Close Building Door | `F` | Nearby Building `[F]` button |
| Enter / Exit Building Interior | `G` (or walk through open door) | Nearby Building `[G]` button |
| Patient Triage Steps (in order) | `1`, `2`, `3` | Patient Triage Panel buttons |
| Toggle Emergency Siren | `Q` | `Siren [Q]` button |
| 112 Central Control Room Dispatch | `Tab` | Top bar `Dispatch` |
| Full Mumbai Mega-Map & District Travel | `M` | Top bar `Map` or click Mini-Map |
| 18-Vehicle Fleet Garage | `V` | Top bar `Fleet` |
| 900-Level Browser & Save/Load | `L` | Top bar `900 Lvls` |
| Online Multiplayer Room Codes | `P` | Top bar `Co-Op` |
| Cycle Camera (`Chase` / `Aerial` / `Hood`) & Zoom | `C` and `+` / `-` | Camera icon |
| Main Menu / Pause | `Esc` | Top-left `Menu` |

---

## Architecture & Project Structure

```text
├── cpp-engine/               # C++17 CityGraph (Dijkstra), 18-Vehicle OOP Fleet & 900-Level Engine
│   ├── include/              # Types.hpp, CityGraph.hpp, VehicleFleet.hpp, LevelCampaign.hpp
│   ├── src/                  # Engine implementations + JSON-RPC IPC binary (drc_engine)
│   ├── tests/                # Automated C++17 verification suite (drc_tests)
│   ├── CMakeLists.txt
│   └── build.sh
├── server/                   # Node.js + Express + Socket.IO + SQLite (node:sqlite) Backend
│   └── src/
│       ├── index.ts          # REST API + Socket.IO server + production static hosting
│       ├── db.ts             # Persistent SQLite schema (players, 900 levels, co-op matches)
│       ├── cppBridge.ts      # Native C++17 child-process IPC bridge with automatic fallback
│       ├── multiplayer.ts    # Authoritative Room Codes, Lobby, Sync State & Reconnects
│       └── server.test.ts    # API + Real Two-Client WebSocket Multiplayer tests
└── frontend/                 # React 19 + TypeScript + Three.js 3D WebGL Client
    └── src/
        ├── data/             # 12 Districts, 18 Vehicles, 12 Disasters, 900 Levels
        ├── world/            # CityGenerator (560k homes, doors, collisions) & WorldRenderer (Three.js)
        ├── game/             # GameSession physics/rescue simulation & Web Audio synthesizer
        ├── network/          # REST API client & Socket.IO Multiplayer client
        ├── components/       # HUD, Control Room, Mega-Map, Garage, 900 Levels, Multiplayer Lobby
        └── tests/            # Frontend gameplay & world-streaming unit tests
```

---

## Installation & Running Locally

### Prerequisites
- **Node.js 22+** (includes built-in `node:sqlite`) and **npm**
- **`g++` (C++17)** (optional on systems without a C++ compiler — the server compiles `cpp-engine` automatically when `g++` is present and provides full TypeScript parity otherwise)

### 1. Install Dependencies
```bash
npm --prefix server install
npm --prefix frontend install
```

### 2. Build the C++17 Simulation Engine
```bash
npm run build:cpp
```

### 3. Run in Development Mode (Multiplayer Backend + Vite 3D Frontend)
Start the authoritative multiplayer & SQLite server (defaults to `0.0.0.0:3001`):
```bash
npm run dev:server
```
In a second terminal, start the Vite 3D web server (defaults to `0.0.0.0:5173`, automatically proxying `/api` and `/socket.io` WebSockets to `:3001`):
```bash
npm run dev:frontend
```
Open `http://localhost:5173` (or your shared network/preview URL) in two browser windows or on two computers to test real-time room-code multiplayer!

### 4. Production Single-Server Deployment
Build everything and serve both the 3D web client and Socket.IO multiplayer server from a single port (`3001`):
```bash
npm run build
npm start
```

---

## Automated Testing

Run all three test suites (**C++17 Engine**, **Frontend 3D/Gameplay Vitest**, and **Backend SQLite + Real Two-Client Socket.IO Multiplayer**):
```bash
npm test
```
