# DrainScope

DrainScope is the first visual analytics system designed for analyzing and improving urban drainage systems.  
By integrating **SWMM** with interactive visualization, DrainScope helps experts identify critical problem areas and design targeted interventions to mitigate overflow risks.


## Overview

This project includes both a backend and a frontend:

- **Backend** – Implemented in Python, interfacing with the SWMM engine through the **PySWMM** API.  
- **Frontend** – Developed in TypeScript using the Vue 3 framework.  
  - Interactive visualizations across the map, analysis, and comparison views.  
  - Visual elements implemented using **D3.js**.  
  - Geospatial context in the map view rendered with **Leaflet.js**.


## Run

### Backend
```bash
cd BackEnd
pip install pyswmm pandas flask flask_cors
python app.py
```

### Frontend
```bash
cd FrontEnd
npm install
npm run dev
```

