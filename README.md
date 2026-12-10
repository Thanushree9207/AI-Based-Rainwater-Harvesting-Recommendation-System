# AI-Based Rainwater Harvesting Recommendation System

## Project Overview

The **AI-Based Rainwater Harvesting Recommendation System** is a machine learning-based decision-support platform designed to analyze building-level rainwater harvesting potential and provide suitable recommendations.

The system uses rainfall data, roof characteristics, building occupancy, water demand, and storage capacity to estimate annual rainwater availability and identify water-demand gaps.

It provides an interactive dashboard for exploring building records, analyzing harvesting potential, predicting water collection, and generating recommendations.

## Key Features

- **Overview Dashboard:** Displays overall building statistics, rainfall, harvesting potential, and water demand.
- **Building Explorer:** Search, filter, and explore individual building records.
- **Building Details:** View detailed information about roof area, rainfall, storage capacity, and water requirements.
- **Potential Analysis:** Visualize harvesting potential, rainfall patterns, and demand coverage.
- **ML-Based Prediction:** Uses a Random Forest Regression model to estimate annual rainwater harvesting volume.
- **Recommendation System:** Provides building-level recommendations and identifies storage limitations and water-demand gaps.
- **Custom Building Entry:** Add new building details and generate predictions.
- **Data Visualization:** Interactive charts for analyzing campus-wise and building-wise performance.

## Dataset Information

The project includes a synthetic dataset containing:

- **1,800 building records**
- 8 campuses
- 12 building categories
- 18 dataset attributes

### Important Dataset Attributes

| Attribute | Description |
|---|---|
| Building ID | Unique building identifier |
| Building Name | Name of the building |
| Roof Area | Available rooftop area |
| Annual Rainfall | Annual rainfall in mm |
| Runoff Coefficient | Roof surface runoff factor |
| Collection Efficiency | Expected collection efficiency |
| Storage Capacity | Available storage capacity |
| Occupancy | Number of building occupants |
| Water Demand | Daily non-potable water requirement |
| Roof Condition | Current roof condition |

**Note:** The dataset is synthetic demonstration data, not actual measured data from real campuses.

## Machine Learning Model

The project uses **Random Forest Regression** to predict annual rainwater harvesting volume.

### Model Configuration

- Algorithm: RandomForestRegressor
- Number of estimators: 400
- Maximum depth: 16
- Training/testing split: 80:20
- Random state: 42

### Model Evaluation

| Evaluation Metric | Result |
|---|---:|
| MAE | 70.8870 m³/year |
| RMSE | 115.2649 m³/year |
| R² Score | 0.974502 |

These results are based on synthetic, formula-generated data and do not represent real-world model performance.

## Technology Stack

### Frontend
- React 19
- TypeScript
- Vite
- Tailwind CSS

### Backend / Data Analysis
- Python
- Pandas
- NumPy
- Scikit-learn
- Streamlit

### Visualization
- Plotly
- Recharts

### Other Libraries
- Joblib
- jsPDF
- Lucide React

## Project Workflow

1. Collect building and rainfall data.
2. Clean and preprocess the dataset.
3. Perform Exploratory Data Analysis (EDA).
4. Calculate rainwater harvesting potential.
5. Apply Random Forest Regression.
6. Predict annual harvesting volume.
7. Analyze water demand and storage limitations.
8. Generate building-level recommendations.
9. Display insights through an interactive dashboard.

## Rainwater Harvesting Calculation

The basic harvesting potential is calculated using:

`Annual Harvest = Roof Area × Annual Rainfall × Runoff Coefficient × Collection Efficiency`

The result is converted into cubic metres by dividing by 1000.

## Installation and Execution

### Option 1: Run the React Application

**Prerequisites:** Node.js and npm.

Clone the repository:

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

Navigate to the project directory:

```bash
cd YOUR_PROJECT_FOLDER
```

Install dependencies:

```bash
npm install
```

Start the application:

```bash
npm run dev
```

Open the local URL displayed in the terminal.

### Option 2: Run the Streamlit Application

Navigate to the Streamlit directory:

```bash
cd streamlit_project
```

Create a virtual environment:

```bash
python -m venv .venv
```

Activate it on Windows:

```bash
.venv\Scripts\activate
```

Install the required libraries:

```bash
pip install -r requirements.txt
```

Generate the missing model file:

```bash
python train_model_if_missing.py
```

Run the application:

```bash
streamlit run app.py
```

Open:

```text
http://localhost:8501
```

## Project Scope

- Software-based rainwater harvesting analysis.
- No physical sensors or IoT devices required.
- Data-driven estimation and recommendations.
- Building-level water availability and demand analysis.
- Interactive dashboard for decision support.

## Future Enhancements

- Integration of real-time rainfall data.
- Location-specific rainfall analysis.
- Improved prediction models using real-world datasets.
- Advanced storage optimization.
- Seasonal rainfall and water-demand forecasting.
- Enhanced recommendation accuracy through local data validation.

## Project Team

Department of Artificial Intelligence and Machine Learning  
BMS Institute of Technology and Management

| Sl. No. | Student Name | USN |
|---|---|---|
| 1 | Thanushree G | 1BY24AI177 |
| 2 | Puspha | 1BY24AI117 |
| 3 | Shanthala S | 1BY24AI143 |
| 4 | Nanditha D V | 1BY24AI090 |

**Academic Year:** 2026–2027

---

*Developed as an academic project to promote sustainable water management through data analytics and machine learning.*
