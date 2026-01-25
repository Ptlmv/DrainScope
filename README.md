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
    - Serve network topology and pre-computed simulation results.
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

## Cached Simulation Results (Optional)

For reproducibility, this repository includes **cached SWMM results** for the paper’s case studies.

- **Type 1 (Initialization cache):** pre-computed simulation results over historical rainfall events for the selected drainage system, used to system initialization.
- **Type 2 (What-if cache):** re-simulation results for the paper’s what-if scenarios.

These caches are **optional**. Deleting them does **not** affect normal system operation; the backend will recompute missing results by running SWMM at runtime (with additional waiting time).

**Locations**

- Initialization cache: `BackEnd/data/riskevents`
- What-if cache: `BackEnd/data/resim`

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
