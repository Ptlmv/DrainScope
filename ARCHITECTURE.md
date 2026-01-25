# DrainScope Architecture & Developer Guide

This document provides an overview of the architecture, core logic, and file organization of **DrainScope**, to support developers who want to understand, extend, or customize the system.

DrainScope couples SWMM-based hydraulic simulation with interactive visual analytics to help experts diagnose urban drainage defects and iteratively refine improvement plans.

---

## 1. High-Level Architecture

DrainScope consists of three tightly coupled parts:

- **Simulation & data layer**

  - SWMM models and rainfall events.
  - Precomputed simulation outputs for historical “risk events”.
  - GeoJSON-based network and topology description.

- **Backend (Python + Flask + PySWMM)**

  - Serves static topology and precomputed indicators.
  - Runs SWMM resimulations for user-modified scenarios.

- **Frontend (Vue 3 + TypeScript + D3 + Leaflet)**
  - Implements three coordinated views:
    - **Map View** – overview and modification of the drainage system.
    - **Analysis View** – analysis of overflow causes.
    - **Comparison View** – comparison of multiple improvement plans.
  - Manages shared state using Pinia stores.

Data flows from PySWMM and precomputed JSON files through the backend APIs to the frontend, where it is interactively explored and manipulated.

---

## 2. User Workflow and Core Logic

A typical analysis session proceeds as follows:

1. **Map-based overview**  
   Users start in the **Map View**, where the drainage network is drawn from `geojson_var.json`. Node, link, and subcatchment features are rendered over a basemap (Leaflet) and visually encoded with precomputed risk indicators. This highlights regions prone to overflow or other system defects.

2. **Region of interest selection**  
   Users narrow the spatial scope by selecting a region of interest (e.g., a problematic neighborhood or junction cluster). The selected components are passed to the backend to identify relevant rainfall events.

3. **Event recommendation and sub-system analysis**  
   The backend recommends severe rainfall events whose simulation results best reflect critical conditions within the selected region. Users pick one event; the **Analysis View** then constructs a drainage-oriented sub-system around a focus junction, combining static topology with dynamic flow behavior. This is visualized as a Sankey-like diagram that shows how inflows from upstream subcatchments propagate through the network.

4. **Local modifications and resimulation**  
   Based on insights from the analysis, users apply targeted modifications directly in the Map View (e.g., changing pipe diameters, altering outlets, adjusting storage units or subcatchment imperviousness). The frontend sends the chosen event and a list of modifications to the backend, which either:

   - retrieves a cached result, or
   - edits the SWMM `.inp` file and runs a new PySWMM simulation.

5. **Plan comparison and iteration**  
   Each scenario (baseline and subsequent plans) is summarized in the **Comparison View** as a bar whose height encodes overflow severity for the region. Selecting a bar synchronizes the Map and Analysis views to that scenario. Users can visually compare plans, inspect inheritance relationships between plans, revert to earlier designs, and continue iterating until reaching a satisfactory solution.

This workflow is reflected directly in the file and module organization described below.

---

## 3. Backend Structure and Data Organization

The backend is implemented in Python and exposed via Flask in `App.py`. It reads static data from the `data/` directory and SWMM input files from `SWMM/`, and uses PySWMM for resimulation.

### 3.1 Directory Layout (Backend)

- `BackEnd/`
  - `App.py` – main Flask application, defines REST endpoints consumed by the frontend.
  - `InitialSim.py` – batch simulation utility that collects SWMM outputs for the selected drainage system under historical rainfall events. These precomputed results are used for system initialization; although generation is time-consuming, it is performed only once per drainage system.
  - `ReSim.py` – resimulation logic using PySWMM, including SWMM input manipulation and result aggregation.
  - `SubExtraction.py` – Python implementation of sub-system extraction.
  - `data/`
    - `rain_combined_2011.csv` – a catalog of rainfall events in 2011 for the selected drainage system (e.g., start/end timestamps).
    - `temp.json` – records metadata for each event stored in resim/. **If you delete any event files under resim/, make sure to also remove the corresponding entries in temp.json to keep them consistent**.
    - `geojson_var.json` – main input for DrainScope. A GeoJSON structure containing:
      - nodes, links, subcatchments, and related features;
      - coordinates for map rendering;
      - precomputed component-level indicators (e.g., overflow frequency per event and in total).
    - `topology_mini_pro.json` – distilled topology derived from `geojson_var.json`. It encodes:
      - adjacency relationships between nodes and links;
      - mapping between nodes, links, and subcatchments;
      - coordinates and other attributes needed for traversal and sub-system extraction.
    - `riskevents/` – precomputed SWMM outputs for a set of severe rainfall events. Each file (e.g., `event139.json`) contains:
      - event time window (`begin_end`);
      - simulation timestamps (`time_series`);
      - time series for subcatchments (`subs`), nodes (`nodes`), and links (`links`).
    - `resim/` – SWMM outputs for user-modified scenarios. These files share the same structure as those in `riskevents/` and are used to cache resimulation results.
  - `SWMM/`
    - SWMM `.inp` files and related assets used as templates for running simulations via PySWMM.

### 3.2 Key Backend Modules

- **`App.py` (Flask API)**  
  Defines the HTTP interface used by the frontend. Important functionalities include:

  - Serving `geojson_var.json` together with derived quantities (e.g., maximum indicator values and arrow data for flow directions).
  - Returning the logical topology stored in `topology_mini_pro.json`.
  - Providing precomputed event results from `data/riskevents/`.
  - Recommending risk events for a selected region.
  - Handling change requests (`/change_property`), orchestrating resimulation (or cache lookup), and returning both detailed event data and summarized risk metrics.

- **`ReSim.py` (SWMM resimulation)**  
  Encapsulates interactions with SWMM through PySWMM. Its responsibilities include:

  - Mapping logical event names (e.g., `event139`) to simulation time windows.
  - Editing SWMM `.inp` files according to user modifications:
    - node-level changes (e.g., outlets, junction-related links),
    - link-level changes (e.g., conduit width or type),
    - subcatchment-level changes (e.g., outlet, imperviousness),
    - storage unit parameter changes.
  - Running SWMM simulations and sampling time series at a fixed interval.
  - Aggregating outputs and saving them as JSON files in `resim/`.
  - Computing derived risk indicators used in the visual interface.

- **`SubExtraction.py` (sub-system extraction algorithm)**  
  Contains a Python implementation of the drainage-oriented sub-system extraction algorithm. Given:

  - a target node,
  - a chosen event, and
  - access to topology and event data,

  it traverses the network upstream and downstream, identifies critical flow paths during overflow time windows, and computes flow contributions of nodes, links, and subcatchments. The same logic is now implemented in TypeScript on the frontend, but this file documents the algorithm for developers who prefer to inspect it in Python.

---

## 4. Frontend Architecture

The frontend is built with **Vue 3** and **TypeScript**, using **D3.js** for visualization and **Leaflet.js** for geospatial context. Shared application state is managed with **Pinia**.

### 4.1 Directory Layout (Frontend)

- `FrontEnd/`
  - `src/`
    - `components/`
      - `views/`
      - `mapView/` – Map View components and layout.
      - `analysisView/` – components for the drainage-oriented Sankey and related analytics.
      - `comparisonView/` – components for comparing multiple simulation scenarios and showing plan inheritance.
    - `stores/`
      - `dataStore.ts` – central Pinia store for:
        - loaded topology and indicators,
        - selected region of interest,
        - current event and simulation results,
        - list of improvement plans and their metadata,
        - cross-view selections and UI state.
      - `handleTopology.ts` – TypeScript implementation of the sub-system extraction logic:
        - traverses the network using `topology_mini_pro.json`,
        - combines static topology with dynamic simulation outputs,
        - produces the data structures required to render the drainage-oriented Sankey diagram.

Other directories contain reusable UI components and optional API wrappers, following standard Vue 3 project organization.

### 4.2 View Responsibilities

- **Map View**

  - Renders the drainage network on top of a map using Leaflet for the base layer and D3 for overlays.
  - Encodes component-level indicators from `geojson_var.json` (e.g., total overflow duration, per-event severity).
  - Supports interaction for:
    - selecting regions of interest;
    - editing infrastructure attributes;
    - triggering event recommendation and resimulation.

- **Analysis View**

  - Focuses on a specific node or small group of nodes in the selected region.
  - Uses `handleTopology.ts` to extract a drainage-oriented sub-system for a chosen event.
  - Visualizes the sub-system as a Sankey-like diagram using D3.
  - Helps users understand causal relationships behind observed overflow.

- **Comparison View**
  - Summarizes each scenario (baseline plus user-defined improvement plans) as a bar encoding overflow severity or other aggregated metrics.
  - Tracks the inheritance relationship between plans (e.g., Plan 3 derived from Plan 2).
  - On selection, broadcasts the chosen scenario back to the Map and Analysis views, allowing detailed inspection and further refinement.

---

## 5. Notes

This document summarizes the main logic, data organization, and file structure of DrainScope from a developer's perspective.  
Developers who plan to adapt the system to new cities, modify the analysis logic, or extend the visual interface can use this as a starting point to locate relevant modules and data flows in the code base.
