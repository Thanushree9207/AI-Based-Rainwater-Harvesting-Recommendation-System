import os
import joblib
import numpy as np
import pandas as pd
import plotly.express as px
import streamlit as st

st.set_page_config(page_title="Rainwater Harvesting Intelligence System", page_icon="💧", layout="wide")

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.join(ROOT, "data", "building_dataset.csv")
MODEL_PATH = os.path.join(ROOT, "model", "rainwater_harvesting_rf_model.joblib")
METRICS_PATH = os.path.join(ROOT, "model", "model_metrics.json")

NAVY = "#17365D"
TEAL = "#0F8B8D"
GREEN = "#3A9D5D"

@st.cache_data
def load_data():
    data = pd.read_csv(DATA_PATH)
    return data

@st.cache_resource
def load_model():
    return joblib.load(MODEL_PATH)

@st.cache_data
def load_metrics():
    import json
    with open(METRICS_PATH, "r", encoding="utf-8") as f:
        return json.load(f)

df = load_data()
model = load_model()
metrics = load_metrics()

st.markdown("""
<style>
.block-container {padding-top: 1.4rem; padding-bottom: 2rem;}
[data-testid="stSidebar"] {background: #f3f7fa;}
[data-testid="stMetric"] {background: white; border: 1px solid #e4ebf1; padding: 14px 16px; border-radius: 12px;}
h1, h2, h3 {color: #17365D;}
div[data-testid="stAlert"] {border-radius: 10px;}
.small-note {font-size: 0.88rem; color: #526477;}
</style>
""", unsafe_allow_html=True)

st.sidebar.markdown("## 💧 RWH Intelligence")
st.sidebar.caption("Building-wise water analytics")
page = st.sidebar.radio(
    "Navigation",
    ["Overview Dashboard", "Building Explorer", "Building Details", "Potential Analysis",
     "ML Prediction", "Recommendations", "About and Data"]
)
st.sidebar.divider()
st.sidebar.warning("SYNTHETIC DEMO DATASET\nAll 1,800 records are fictional and are not measured campus or government data.")
st.sidebar.caption("MVP • Annual estimates • Metric units")

def fmt(value, digits=1):
    return f"{value:,.{digits}f}"

def filtered_data():
    data = df.copy()
    search = st.sidebar.text_input("Search building or ID")
    campus = st.sidebar.multiselect("Campus", sorted(data.campus_name.unique()))
    btype = st.sidebar.multiselect("Building type", sorted(data.building_type.unique()))
    zone = st.sidebar.multiselect("Campus zone", sorted(data.campus_zone.unique()))
    roof = st.sidebar.multiselect("Roof condition", sorted(data.roof_condition.unique()))
    if search:
        mask = data["building_name"].str.contains(search, case=False, na=False) | data["building_id"].str.contains(search, case=False, na=False)
        data = data[mask]
    if campus: data = data[data.campus_name.isin(campus)]
    if btype: data = data[data.building_type.isin(btype)]
    if zone: data = data[data.campus_zone.isin(zone)]
    if roof: data = data[data.roof_condition.isin(roof)]
    return data

def kpi_row(data):
    cols = st.columns(3)
    cols[0].metric("Total buildings", f"{len(data):,}")
    cols[1].metric("Total roof area", f"{data.roof_area_m2.sum():,.0f} m²")
    cols[2].metric("Annual harvest potential", f"{data.estimated_annual_harvest_m3.sum():,.0f} m³")
    cols = st.columns(3)
    cols[0].metric("Annual water demand", f"{data.estimated_annual_demand_m3.sum():,.0f} m³")
    cols[1].metric("Water-demand gap", f"{data.water_demand_gap_m3.sum():,.0f} m³")
    cols[2].metric("Average demand coverage", f"{data.demand_coverage_pct.mean():,.1f}%")

def show_metrics():
    c1, c2, c3 = st.columns(3)
    c1.metric("MAE", f"{metrics['mae_m3_year']:.2f} m³/year")
    c2.metric("RMSE", f"{metrics['rmse_m3_year']:.2f} m³/year")
    c3.metric("R²", f"{metrics['r2']:.4f}")
    st.caption(f"Evaluation used {metrics['training_rows']:,} training rows and {metrics['test_rows']:,} held-out test rows (80:20 split). Metrics are from synthetic data only.")

if page == "Overview Dashboard":
    st.title("Rainwater Harvesting Intelligence System")
    st.caption("Building-wise estimation, demand-gap analysis and machine-learning prediction")
    st.info("Synthetic Demo Dataset • 1,800 fictional building records • 8 fictional campuses")
    kpi_row(df)
    left, right = st.columns(2)
    with left:
        by_type = df.groupby("building_type", as_index=False).estimated_annual_harvest_m3.sum().sort_values("estimated_annual_harvest_m3", ascending=False)
        fig = px.bar(by_type, x="building_type", y="estimated_annual_harvest_m3", title="Annual harvest potential by building type", labels={"building_type":"Building type","estimated_annual_harvest_m3":"Harvest (m³/year)"}, color_discrete_sequence=[TEAL])
        fig.update_layout(xaxis_tickangle=-30)
        st.plotly_chart(fig, use_container_width=True)
    with right:
        by_campus = df.groupby("campus_name", as_index=False).water_demand_gap_m3.sum().sort_values("water_demand_gap_m3", ascending=False)
        fig = px.bar(by_campus, x="campus_name", y="water_demand_gap_m3", title="Annual water-demand gap by campus", labels={"campus_name":"Campus","water_demand_gap_m3":"Gap (m³/year)"}, color_discrete_sequence=[GREEN])
        fig.update_layout(xaxis_tickangle=-25)
        st.plotly_chart(fig, use_container_width=True)
    st.subheader("Highest harvesting-potential buildings")
    st.dataframe(df.nlargest(10, "estimated_annual_harvest_m3")[["building_name","campus_name","building_type","roof_area_m2","estimated_annual_harvest_m3","water_demand_gap_m3"]], use_container_width=True, hide_index=True)

elif page == "Building Explorer":
    st.title("Building Explorer")
    st.write("Search, filter and export the building-level dataset. Use the sidebar filters to narrow the records.")
    data = filtered_data()
    sort_col = st.selectbox("Sort records by", ["estimated_annual_harvest_m3","water_demand_gap_m3","roof_area_m2","demand_coverage_pct","building_name"])
    order = st.radio("Sort order", ["Descending","Ascending"], horizontal=True)
    data = data.sort_values(sort_col, ascending=(order == "Ascending"))
    page_size = st.selectbox("Rows per page", [10, 25, 50, 100], index=1)
    pages = max(1, int(np.ceil(len(data) / page_size)))
    page_num = st.number_input("Page", min_value=1, max_value=pages, value=1, step=1)
    start = (int(page_num)-1)*page_size
    view = data.iloc[start:start+page_size]
    st.caption(f"{len(data):,} matching buildings • Page {page_num} of {pages}")
    st.dataframe(view, use_container_width=True, hide_index=True)
    st.download_button("Download filtered records (CSV)", data=data.to_csv(index=False).encode("utf-8"), file_name="filtered_rainwater_buildings.csv", mime="text/csv")

elif page == "Building Details":
    st.title("Building Details")
    data = filtered_data()
    if data.empty:
        st.warning("No buildings match the current sidebar filters.")
    else:
        options = data.apply(lambda r: f"{r.building_id} — {r.building_name} ({r.campus_name})", axis=1).tolist()
        chosen = st.selectbox("Select a building", options)
        building_id = chosen.split(" — ")[0]
        row = data.loc[data.building_id == building_id].iloc[0]
        st.subheader(row["building_name"])
        st.caption(f"{row['building_id']} • {row['building_type']} • {row['campus_name']} • {row['campus_zone']}")
        a,b,c,d = st.columns(4)
        a.metric("Roof area", f"{row.roof_area_m2:,.0f} m²")
        b.metric("Annual rainfall", f"{row.annual_rainfall_mm:,.0f} mm")
        c.metric("Storage capacity", f"{row.storage_capacity_m3:,.1f} m³")
        d.metric("Roof condition", row.roof_condition)
        a,b,c = st.columns(3)
        a.metric("Annual harvest", f"{row.estimated_annual_harvest_m3:,.1f} m³")
        b.metric("Annual demand", f"{row.estimated_annual_demand_m3:,.1f} m³")
        c.metric("Usable annual supply", f"{row.usable_annual_supply_m3:,.1f} m³")
        a,b,c = st.columns(3)
        a.metric("Water-demand gap", f"{row.water_demand_gap_m3:,.1f} m³")
        b.metric("Demand coverage", f"{row.demand_coverage_pct:,.1f}%")
        c.metric("Occupancy", f"{int(row.occupancy_persons):,} persons")
        st.subheader("Catchment-to-use calculation")
        st.write(f"Roof area × rainfall × runoff coefficient × collection efficiency ÷ 1,000 = **{row.estimated_annual_harvest_m3:,.2f} m³/year**")
        st.write(f"Usable supply = min(annual harvest, storage capacity × 12) = **{row.usable_annual_supply_m3:,.2f} m³/year**")
        st.caption("Storage capacity × 12 is an illustrative annual turnover proxy, not a detailed tank simulation.")
        st.json({k: (float(v) if isinstance(v, (np.floating,)) else int(v) if isinstance(v, (np.integer,)) else v) for k,v in row.to_dict().items()})

elif page == "Potential Analysis":
    st.title("Potential Analysis")
    data = filtered_data()
    if data.empty:
        st.warning("No records match the selected filters.")
    else:
        top_n = st.slider("Number of buildings in ranking charts", 5, 30, 10)
        top = data.nlargest(top_n, "estimated_annual_harvest_m3")
        fig = px.bar(top.sort_values("estimated_annual_harvest_m3"), x="estimated_annual_harvest_m3", y="building_name", orientation="h", title=f"Top {top_n} buildings by annual harvest", labels={"estimated_annual_harvest_m3":"Harvest (m³/year)","building_name":"Building"}, color_discrete_sequence=[TEAL])
        st.plotly_chart(fig, use_container_width=True)
        c1,c2 = st.columns(2)
        with c1:
            typ = data.groupby("building_type", as_index=False).agg(harvest=("estimated_annual_harvest_m3","sum"), gap=("water_demand_gap_m3","sum"))
            fig = px.bar(typ, x="building_type", y="harvest", title="Harvest by building category", labels={"harvest":"Harvest (m³/year)","building_type":"Category"}, color_discrete_sequence=[GREEN])
            fig.update_layout(xaxis_tickangle=-30)
            st.plotly_chart(fig, use_container_width=True)
        with c2:
            campus = data.groupby("campus_name", as_index=False).agg(harvest=("estimated_annual_harvest_m3","sum"), gap=("water_demand_gap_m3","sum"))
            fig = px.bar(campus, x="campus_name", y="harvest", title="Harvest by campus", labels={"harvest":"Harvest (m³/year)","campus_name":"Campus"}, color_discrete_sequence=[NAVY])
            fig.update_layout(xaxis_tickangle=-25)
            st.plotly_chart(fig, use_container_width=True)
        fig = px.scatter(data, x="roof_area_m2", y="estimated_annual_harvest_m3", color="building_type", hover_name="building_name", hover_data=["campus_name","annual_rainfall_mm"], title="Roof area versus annual harvesting potential", labels={"roof_area_m2":"Roof area (m²)","estimated_annual_harvest_m3":"Harvest (m³/year)"})
        st.plotly_chart(fig, use_container_width=True)
        gap_top = data.nlargest(top_n, "water_demand_gap_m3")
        fig = px.bar(gap_top.sort_values("water_demand_gap_m3"), x="water_demand_gap_m3", y="building_name", orientation="h", title=f"Top {top_n} water-demand gaps", labels={"water_demand_gap_m3":"Gap (m³/year)","building_name":"Building"}, color_discrete_sequence=["#C56B43"])
        st.plotly_chart(fig, use_container_width=True)

elif page == "ML Prediction":
    st.title("ML Prediction")
    st.write("Predict the theoretical annual rooftop harvesting potential for a new building using the trained Random Forest model.")
    st.info("The model is trained and evaluated on synthetic demonstration data. Its metrics are not evidence of real-world accuracy.")
    with st.form("prediction_form"):
        c1,c2,c3 = st.columns(3)
        roof = c1.number_input("Roof area (m²)", min_value=1.0, max_value=100000.0, value=1200.0, step=50.0)
        rain = c2.number_input("Annual rainfall (mm)", min_value=1.0, max_value=5000.0, value=950.0, step=25.0)
        storage = c3.number_input("Storage capacity (m³)", min_value=0.1, max_value=10000.0, value=60.0, step=5.0)
        c1,c2 = st.columns(2)
        runoff = c1.slider("Runoff coefficient", 0.0, 1.0, 0.82, 0.01)
        efficiency = c2.slider("Collection efficiency", 0.0, 1.0, 0.88, 0.01)
        submitted = st.form_submit_button("Predict annual harvest", type="primary")
    if submitted:
        values = pd.DataFrame([[roof,rain,runoff,efficiency,storage]], columns=["roof_area_m2","annual_rainfall_mm","runoff_coefficient","collection_efficiency","storage_capacity_m3"])
        result = float(model.predict(values)[0])
        formula = roof * rain * runoff * efficiency / 1000
        st.success(f"Random Forest predicted annual harvest: {result:,.2f} m³/year")
        st.write(f"Formula-based theoretical estimate for comparison: **{formula:,.2f} m³/year**")
        st.caption("The prediction is an approximation learned from synthetic examples. The formula estimate is the direct calculation from the supplied inputs.")
    st.subheader("Model performance")
    show_metrics()
    st.subheader("Model input features")
    st.write(", ".join(["Roof area", "Annual rainfall", "Runoff coefficient", "Collection efficiency", "Storage capacity"]))
    st.caption("Storage capacity is included as a model input, although the theoretical harvest equation itself is independent of tank capacity. The model can therefore learn a small spurious relationship from synthetic sampling.")

elif page == "Recommendations":
    st.title("Recommendations")
    st.write("Rule-based screening suggestions derived from the synthetic building records. These are planning prompts, not certified engineering designs.")
    maintenance = df[df.roof_condition == "Needs Maintenance"].sort_values("roof_area_m2", ascending=False)
    high_potential = df.nlargest(10, "estimated_annual_harvest_m3")
    high_gap = df.nlargest(10, "water_demand_gap_m3")
    storage_limited = df[(df.estimated_annual_harvest_m3 > df.storage_capacity_m3*12*0.95) & (df.storage_capacity_m3*12 < df.estimated_annual_harvest_m3)].sort_values("estimated_annual_harvest_m3", ascending=False).head(15)
    st.subheader(f"Roof inspection priority ({len(maintenance):,} buildings)")
    st.caption("Inspect and repair roofs marked Needs Maintenance before relying on their collection estimates.")
    st.dataframe(maintenance[["building_name","campus_name","roof_area_m2","roof_condition","estimated_annual_harvest_m3"]].head(20), use_container_width=True, hide_index=True)
    st.subheader("High harvesting potential")
    st.dataframe(high_potential[["building_name","campus_name","roof_area_m2","annual_rainfall_mm","estimated_annual_harvest_m3"]], use_container_width=True, hide_index=True)
    st.subheader("Large water-demand gaps")
    st.dataframe(high_gap[["building_name","campus_name","estimated_annual_demand_m3","usable_annual_supply_m3","water_demand_gap_m3"]], use_container_width=True, hide_index=True)
    st.subheader("Potentially storage-constrained buildings")
    st.caption("These buildings have estimated harvest exceeding the simplified annual storage proxy; investigate tank sizing, turnover, overflow and demand timing.")
    st.dataframe(storage_limited[["building_name","campus_name","estimated_annual_harvest_m3","storage_capacity_m3","usable_annual_supply_m3"]], use_container_width=True, hide_index=True)
    st.info("Design considerations for qualified review: roof condition, leaf screens, first-flush diversion, filtration, safe overflow routing, tank access and maintenance.")

elif page == "About and Data":
    st.title("About and Data")
    st.subheader("Project overview")
    st.write("The Rainwater Harvesting Intelligence System is a data-driven MVP for building-wise rooftop rainwater harvesting estimation, water-demand analysis, machine-learning prediction and decision-support recommendations.")
    st.subheader("Dataset")
    st.write(f"The workbook contains {len(df):,} synthetic building records across {df.campus_name.nunique()} fictional campuses and {df.building_type.nunique()} building categories.")
    st.warning("All names, campuses and measurements are synthetic. They are not verified real-world observations or official rainfall records.")
    st.subheader("Mathematical calculations")
    st.latex(r"H = \frac{A \times R \times C_r \times E_c}{1000}")
    st.write("Annual demand = daily non-potable demand × 365.")
    st.write("Usable annual supply = min(annual harvest, storage capacity × 12).")
    st.write("Water-demand gap = max(annual demand − usable supply, 0).")
    st.write("Demand coverage = usable supply ÷ annual demand × 100.")
    st.warning("Storage capacity × 12 is a simplified illustrative annual turnover proxy, not a detailed tank simulation. It does not model daily rainfall, tank inflow/outflow, overflow or seasonal demand.")
    st.subheader("Machine-learning methodology")
    st.write("Random Forest Regressor • 80:20 train-test split • target: estimated_annual_harvest_m3 • five numerical input features.")
    show_metrics()
    st.subheader("Limitations and future work")
    st.markdown("""
    - Replace synthetic inputs with measured roof areas, local rainfall time series and building demand records.
    - Model daily or monthly rainfall distribution, tank levels, overflow and seasonal demand.
    - Validate runoff coefficients and collection efficiencies by roof material and condition.
    - Add water-quality testing, first-flush losses, filtration, costs and site-specific engineering constraints.
    - Validate model performance against field measurements before operational use.
    """)
    st.download_button("Download full dataset (CSV)", data=df.to_csv(index=False).encode("utf-8"), file_name="rainwater_building_dataset.csv", mime="text/csv")

st.sidebar.divider()
st.sidebar.caption("Rainwater Harvesting Intelligence System • Academic MVP")
