# DrainScope

DrainScope is the first visual analytics system designed for analyzing and improving urban drainage systems.  
By integrating **SWMM** with interactive visualization, DrainScope helps experts identify critical problem areas and design targeted interventions to mitigate overflow risks.

---

## Overview

This project includes both a backend and a frontend:

- **Backend**

  - Implemented in **Python**.
  - Uses **PySWMM** to run SWMM simulations.
  - Exposes a **Flask** API to:
    - Serve network topology and precomputed indicators.
    - Run resimulations for user-modified scenarios.
    - Return results in JSON format for visualization.

- **Frontend**
  - Implemented in **TypeScript** using **Vue 3**.
  - Uses **D3.js** for custom visualizations and **Leaflet.js** for map rendering.
  - Provides three coordinated views:
    - **Map View** – overview and modification of the drainage system.
    - **Analysis View** – analysis of overflow causes based on drainage-oriented sub-systems.
    - **Comparison View** – comparison and management of multiple improvement plans.

For implementation details and developer-oriented documentation, see  
👉 [`ARCHITECTURE.md`](./ARCHITECTURE.md).

---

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
