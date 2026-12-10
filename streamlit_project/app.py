import json
import os
import joblib
import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

st.set_page_config(
    page_title="AI-Based Rainwater Harvesting Recommendation System",
    page_icon="💧",
    layout="wide",
)

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.join(ROOT, "data", "building_dataset.csv")
MODEL_PATH = os.path.join(ROOT, "model", "rainwater_harvesting_rf_model.joblib")
METRICS_PATH = os.path.join(ROOT, "model", "model_metrics.json")
REPORT_PATH = os.path.join(ROOT, "model", "model_evaluation_report.txt")

NAVY = "#17365D"
TEAL = "#0F8B8D"
GREEN = "#3A9D5D"
AMBER = "#C56B43"

MODEL_FEATURES = [
    "roof_area_m2",
    "annual_rainfall_mm",
    "runoff_coefficient",
    "collection_efficiency",
    "storage_capacity_m3",
]


@st.cache_data
def load_data():
    if not os.path.exists(DATA_PATH):
        return None, f"Dataset file not found at {DATA_PATH}"
    data = pd.read_csv(DATA_PATH)
    return data, None


@st.cache_resource
def load_model():
    if not os.path.exists(MODEL_PATH):
        return None, (
            f"Trained model file not found at `{MODEL_PATH}`. "
            "Copy your existing `rainwater_harvesting_rf_model.joblib` into the `model/` folder "
            "or run `python train_model_if_missing.py` to generate it using the exact report configuration."
        )
    try:
        loaded = joblib.load(MODEL_PATH)
        return loaded, None
    except Exception as exc:
        return None, f"Failed to load model from `{MODEL_PATH}`: {exc}"


@st.cache_data
def load_metrics():
    if os.path.exists(METRICS_PATH):
        with open(METRICS_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return {
        "training_rows": 1440,
        "test_rows": 360,
        "mae_m3_year": 70.887,
        "rmse_m3_year": 115.2649,
        "r2": 0.974502,
    }


df, data_error = load_data()
model, model_error = load_model()
metrics = load_metrics()

st.markdown(
    """
<style>
.block-container {padding-top: 1.4rem; padding-bottom: 2.2rem;}
[data-testid="stSidebar"] {background: #f3f7fa; border-right: 1px solid #e1e8f0;}
[data-testid="stMetric"] {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    padding: 14px 16px;
    border-radius: 10px;
}
h1, h2, h3 {color: #17365D;}
div[data-testid="stAlert"] {border-radius: 8px;}
.small-note {font-size: 0.88rem; color: #526477;}
</style>
""",
    unsafe_allow_html=True,
)

st.sidebar.markdown("## 💧 RWH Intelligence")
st.sidebar.caption("AI-Based Rainwater Harvesting Recommendation System")
page = st.sidebar.radio(
    "Navigation",
    [
        "Overview Dashboard",
        "Building Explorer",
        "Building Details",
        "Potential Analysis",
        "ML Prediction",
        "Recommendation System",
        "About and Data",
    ],
)
st.sidebar.divider()

if data_error:
    st.error(data_error)
    st.stop()

missing_counts = df.isna().sum()
total_missing = int(missing_counts.sum())
if total_missing > 0:
    st.sidebar.warning(
        f"Dataset contains {total_missing} missing cell(s). Original records are preserved; "
        "aggregations ignore missing values without mutating source rows."
    )

st.sidebar.info(
    "INSTITUTIONAL DATASET\n\n"
    f"{len(df):,} campus building records · {df['campus_name'].nunique()} university campuses."
)
st.sidebar.caption("Annual estimates · Metric units (m², mm, m³)")


def filtered_data():
    data = df.copy()
    search = st.sidebar.text_input("Search building name or ID")
    campus = st.sidebar.multiselect("Campus", sorted(data["campus_name"].dropna().unique()))
    btype = st.sidebar.multiselect("Building type", sorted(data["building_type"].dropna().unique()))
    zone = st.sidebar.multiselect("Campus zone", sorted(data["campus_zone"].dropna().unique()))
    roof = st.sidebar.multiselect("Roof condition", sorted(data["roof_condition"].dropna().unique()))
    if search:
        mask = data["building_name"].astype(str).str.contains(search, case=False, na=False) | data[
            "building_id"
        ].astype(str).str.contains(search, case=False, na=False)
        data = data[mask]
    if campus:
        data = data[data["campus_name"].isin(campus)]
    if btype:
        data = data[data["building_type"].isin(btype)]
    if zone:
        data = data[data["campus_zone"].isin(zone)]
    if roof:
        data = data[data["roof_condition"].isin(roof)]
    return data


def show_metrics():
    c1, c2, c3 = st.columns(3)
    c1.metric("Held-out Test MAE", f"{metrics['mae_m3_year']:.2f} m³/year")
    c2.metric("Held-out Test RMSE", f"{metrics['rmse_m3_year']:.2f} m³/year")
    c3.metric("Held-out Test R²", f"{metrics['r2']:.4f}")
    st.caption(
        f"RandomForestRegressor evaluated on {metrics['training_rows']:,} training rows and "
        f"{metrics['test_rows']:,} held-out test rows (80:20 split, random_state=42)."
    )


def generate_building_recommendations(
    roof_area_m2: float,
    annual_rainfall_mm: float,
    runoff_coefficient: float,
    collection_efficiency: float,
    storage_capacity_m3: float,
    predicted_harvest_m3: float,
    annual_demand_m3: float | None = None,
    roof_condition: str | None = None,
):
    recs = []
    storage_proxy_m3 = storage_capacity_m3 * 12.0
    usable_supply_m3 = min(predicted_harvest_m3, storage_proxy_m3)

    median_roof = float(df["roof_area_m2"].median())
    p75_roof = float(df["roof_area_m2"].quantile(0.75))
    median_rain = float(df["annual_rainfall_mm"].median())
    p75_rain = float(df["annual_rainfall_mm"].quantile(0.75))
    p25_harvest = float(df["estimated_annual_harvest_m3"].quantile(0.25))

    # 1. Roof area assessment
    if roof_area_m2 >= p75_roof:
        recs.append(
            (
                "High Catchment Area Advantage",
                f"With a roof area of {roof_area_m2:,.1f} m² (above the 75th percentile of {p75_roof:,.0f} m² in the dataset), "
                f"the building offers strong rooftop catchment scale capable of yielding {predicted_harvest_m3:,.1f} m³/year.",
            )
        )
    elif roof_area_m2 >= median_roof:
        recs.append(
            (
                "Moderate-to-Strong Catchment Area",
                f"Roof area ({roof_area_m2:,.1f} m²) exceeds the dataset median ({median_roof:,.0f} m²), "
                "supporting viable institutional rainwater collection if conveyance losses are minimized.",
            )
        )
    else:
        recs.append(
            (
                "Catchment-Area Constraint",
                f"Roof area ({roof_area_m2:,.1f} m²) is below the dataset median ({median_roof:,.0f} m²), "
                "which naturally caps total collectible volume unless paired with adjacent building roofs.",
            )
        )

    # 2. Rainfall vs. storage capacity check
    if predicted_harvest_m3 > storage_proxy_m3:
        overflow_m3 = predicted_harvest_m3 - storage_proxy_m3
        recommended_tank_m3 = predicted_harvest_m3 / 12.0
        recs.append(
            (
                "Review Storage Capacity (Storage-Constrained)",
                f"Predicted harvest ({predicted_harvest_m3:,.1f} m³/year) exceeds the simplified annual tank turnover proxy "
                f"({storage_capacity_m3:,.1f} m³ × 12 = {storage_proxy_m3:,.1f} m³/year) by {overflow_m3:,.1f} m³/year. "
                f"Consider evaluating an expanded storage capacity near {recommended_tank_m3:,.1f} m³ or conducting a daily rainfall tank-sizing simulation.",
            )
        )
    elif annual_rainfall_mm >= p75_rain and storage_capacity_m3 < float(df["storage_capacity_m3"].median()):
        recs.append(
            (
                "High Rainfall with Compact Tank",
                f"Annual rainfall ({annual_rainfall_mm:,.0f} mm) is in the upper quartile while storage capacity ({storage_capacity_m3:,.1f} m³) "
                "is below the dataset median. Verify monsoon peak overflow and drawdown schedules.",
            )
        )
    else:
        recs.append(
            (
                "Adequate Indicative Storage Ratio",
                f"Under the simplified 12× annual turnover proxy ({storage_proxy_m3:,.1f} m³/year), "
                f"current storage ({storage_capacity_m3:,.1f} m³) can accommodate the estimated harvest ({predicted_harvest_m3:,.1f} m³/year).",
            )
        )

    # 3. Demand coverage assessment (if demand is provided)
    if annual_demand_m3 is not None and annual_demand_m3 > 0:
        gap_m3 = max(annual_demand_m3 - usable_supply_m3, 0.0)
        coverage_pct = (usable_supply_m3 / annual_demand_m3) * 100.0
        if coverage_pct < 25.0:
            recs.append(
                (
                    "Low Demand Coverage — Dual Supply & Conservation Needed",
                    f"Usable supply ({usable_supply_m3:,.1f} m³/year) covers only {coverage_pct:.1f}% of annual non-potable demand "
                    f"({annual_demand_m3:,.1f} m³/year), leaving a {gap_m3:,.1f} m³/year gap. "
                    "Evaluate low-flow fixtures, greywater reuse, and expanded storage if harvest exceeds tank turnover.",
                )
            )
        elif coverage_pct < 75.0:
            recs.append(
                (
                    "Partial Demand Coverage",
                    f"Usable supply covers {coverage_pct:.1f}% of annual demand, leaving a {gap_m3:,.1f} m³/year water-demand gap. "
                    "Prioritize harvesting for landscape irrigation and flushing loads.",
                )
            )
        else:
            recs.append(
                (
                    "High Demand Coverage Potential",
                    f"Usable supply ({usable_supply_m3:,.1f} m³/year) covers {coverage_pct:.1f}% of estimated annual non-potable demand "
                    f"({annual_demand_m3:,.1f} m³/year), making this building a strong candidate for near-self-sufficient non-potable supply.",
                )
            )

    # 4. Limiting factor diagnosis for low harvest or suboptimal coefficients
    limiting = []
    if roof_area_m2 < median_roof:
        limiting.append(f"smaller roof area ({roof_area_m2:,.0f} m²)")
    if annual_rainfall_mm < median_rain:
        limiting.append(f"below-median rainfall ({annual_rainfall_mm:,.0f} mm)")
    if runoff_coefficient < 0.78:
        limiting.append(f"low runoff coefficient ({runoff_coefficient:.2f})")
    if collection_efficiency < 0.78:
        limiting.append(f"low collection efficiency ({collection_efficiency:.2f})")

    if predicted_harvest_m3 < p25_harvest or len(limiting) >= 2:
        factor_text = ", ".join(limiting) if limiting else "combined moderate input magnitudes"
        recs.append(
            (
                "Limiting Input Factors Identified",
                f"Harvesting potential ({predicted_harvest_m3:,.1f} m³/year) is constrained primarily by {factor_text}. "
                "Improving guttering, first-flush maintenance, and roof sealing can raise collection efficiency and runoff yield.",
            )
        )

    # 5. Roof condition check
    if roof_condition == "Needs Maintenance":
        recs.append(
            (
                "Priority Roof Inspection & Repair",
                "Roof condition is marked 'Needs Maintenance'. Clean gutters, repair waterproofing membranes, and install leaf screens "
                "and first-flush diverters before commissioning collection.",
            )
        )
    elif roof_condition == "Fair":
        recs.append(
            (
                "Scheduled Preventive Maintenance",
                "Roof condition is 'Fair'. Perform pre-monsoon gutter cleaning and downspout screen inspection to sustain collection efficiency.",
            )
        )

    return recs


if page == "Overview Dashboard":
    st.title("AI-Based Rainwater Harvesting Recommendation System")
    st.caption("Overview of rooftop harvesting potential, water demand, storage constraints, and coverage across campuses")
    st.info(
        f"Institutional Building Dataset · {len(df):,} building records · "
        f"{df['campus_name'].nunique()} university campuses · {df['building_type'].nunique()} building types"
    )

    total_harvest = float(df["estimated_annual_harvest_m3"].sum())
    total_usable = float(df["usable_annual_supply_m3"].sum())
    total_demand = float(df["estimated_annual_demand_m3"].sum())
    total_gap = float(df["water_demand_gap_m3"].sum())
    avg_rain = float(df["annual_rainfall_mm"].mean())
    avg_roof = float(df["roof_area_m2"].mean())
    overall_coverage_pct = (total_usable / total_demand) * 100.0 if total_demand > 0 else 0.0
    avg_building_coverage_pct = float(df["demand_coverage_pct"].mean())

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Total Buildings", f"{len(df):,}")
    c2.metric("Total Annual Harvest Potential", f"{total_harvest:,.0f} m³")
    c3.metric("Average Annual Rainfall", f"{avg_rain:,.1f} mm")
    c4.metric("Average Roof Area", f"{avg_roof:,.1f} m²")

    c5, c6, c7, c8 = st.columns(4)
    c5.metric("Total Annual Water Demand", f"{total_demand:,.0f} m³")
    c6.metric("Total Usable Annual Supply", f"{total_usable:,.0f} m³")
    c7.metric("Total Water-Demand Gap", f"{total_gap:,.0f} m³")
    c8.metric(
        "Overall Demand Coverage",
        f"{overall_coverage_pct:.1f}%",
        help="Aggregate Total Usable Annual Supply ÷ Total Estimated Annual Demand × 100. "
        f"Mean building-level coverage is {avg_building_coverage_pct:.1f}%.",
    )

    # Meaningful insights
    storage_constrained_count = int((df["usable_annual_supply_m3"] < df["estimated_annual_harvest_m3"]).sum())
    maint_count = int((df["roof_condition"] == "Needs Maintenance").sum())
    top_type = df.groupby("building_type")["estimated_annual_harvest_m3"].sum().idxmax()
    top_campus = df.groupby("campus_name")["estimated_annual_harvest_m3"].sum().idxmax()
    st.markdown(
        f"**Dataset Insights:** {storage_constrained_count:,} of {len(df):,} buildings "
        f"({storage_constrained_count / len(df) * 100:.1f}%) are storage-constrained under the `storage × 12` proxy, "
        f"leaving {total_harvest - total_usable:,.0f} m³/year uncaptured. "
        f"**{maint_count:,}** buildings require roof maintenance prior to reliance on collection estimates. "
        f"**{top_type}** contributes the largest category harvest, and **{top_campus}** leads overall campus harvesting potential."
    )

    left, right = st.columns(2)
    with left:
        by_type = (
            df.groupby("building_type", as_index=False)["estimated_annual_harvest_m3"]
            .sum()
            .sort_values("estimated_annual_harvest_m3", ascending=False)
        )
        fig = px.bar(
            by_type,
            x="building_type",
            y="estimated_annual_harvest_m3",
            title="Estimated Annual Harvest Potential by Building Type",
            labels={"building_type": "Building Type", "estimated_annual_harvest_m3": "Harvest (m³/year)"},
            color_discrete_sequence=[TEAL],
        )
        fig.update_layout(xaxis_tickangle=-30, margin=dict(t=45, b=20))
        st.plotly_chart(fig, use_container_width=True)

    with right:
        by_campus = (
            df.groupby("campus_name", as_index=False)
            .agg(
                harvest=("estimated_annual_harvest_m3", "sum"),
                usable=("usable_annual_supply_m3", "sum"),
                gap=("water_demand_gap_m3", "sum"),
            )
            .sort_values("gap", ascending=False)
        )
        fig2 = go.Figure()
        fig2.add_bar(name="Usable Supply (m³)", x=by_campus["campus_name"], y=by_campus["usable"], marker_color=TEAL)
        fig2.add_bar(name="Water-Demand Gap (m³)", x=by_campus["campus_name"], y=by_campus["gap"], marker_color=NAVY)
        fig2.update_layout(
            barmode="group",
            title="Campus-Wise Usable Supply vs. Water-Demand Gap",
            xaxis_tickangle=-25,
            yaxis_title="Volume (m³/year)",
            margin=dict(t=45, b=20),
        )
        st.plotly_chart(fig2, use_container_width=True)

    st.subheader("Top 10 Buildings by Estimated Annual Harvesting Potential")
    st.dataframe(
        df.nlargest(10, "estimated_annual_harvest_m3")[
            [
                "building_id",
                "building_name",
                "campus_name",
                "building_type",
                "roof_area_m2",
                "annual_rainfall_mm",
                "estimated_annual_harvest_m3",
                "usable_annual_supply_m3",
                "water_demand_gap_m3",
                "demand_coverage_pct",
            ]
        ],
        use_container_width=True,
        hide_index=True,
    )

elif page == "Building Explorer":
    st.title("Building Explorer")
    st.write("Search, filter, sort, and export all building records using the sidebar controls.")
    data = filtered_data()

    c1, c2, c3 = st.columns([2, 1, 1])
    sort_col = c1.selectbox(
        "Sort records by",
        [
            "estimated_annual_harvest_m3",
            "usable_annual_supply_m3",
            "water_demand_gap_m3",
            "roof_area_m2",
            "annual_rainfall_mm",
            "demand_coverage_pct",
            "building_name",
        ],
    )
    order = c2.radio("Sort order", ["Descending", "Ascending"], horizontal=True)
    page_size = c3.selectbox("Rows per page", [10, 25, 50, 100], index=1)

    data = data.sort_values(sort_col, ascending=(order == "Ascending"))
    pages = max(1, int(np.ceil(len(data) / page_size)))
    page_num = st.number_input("Page", min_value=1, max_value=pages, value=1, step=1)
    start = (int(page_num) - 1) * page_size
    view = data.iloc[start : start + page_size]
    st.caption(f"{len(data):,} matching buildings · Page {page_num} of {pages}")
    st.dataframe(view, use_container_width=True, hide_index=True)
    st.download_button(
        "Download filtered records (CSV)",
        data=data.to_csv(index=False).encode("utf-8"),
        file_name="filtered_rainwater_buildings.csv",
        mime="text/csv",
    )

elif page == "Building Details":
    st.title("Building Details")
    data = filtered_data()
    if data.empty:
        st.warning("No buildings match the current sidebar filters.")
    else:
        options = data.apply(lambda r: f"{r['building_id']} — {r['building_name']} ({r['campus_name']})", axis=1).tolist()
        chosen = st.selectbox("Select a building", options)
        building_id = chosen.split(" — ")[0]
        row = data.loc[data["building_id"] == building_id].iloc[0]

        st.subheader(row["building_name"])
        st.caption(f"{row['building_id']} · {row['building_type']} · {row['campus_name']} · {row['campus_zone']}")

        a, b, c, d, e = st.columns(5)
        a.metric("Roof Area", f"{row['roof_area_m2']:,.1f} m²")
        b.metric("Annual Rainfall", f"{row['annual_rainfall_mm']:,.1f} mm")
        c.metric("Runoff Coefficient", f"{row['runoff_coefficient']:.3f}")
        d.metric("Collection Efficiency", f"{row['collection_efficiency']:.3f}")
        e.metric("Storage Capacity", f"{row['storage_capacity_m3']:,.2f} m³")

        f1, f2, f3, f4, f5 = st.columns(5)
        f1.metric("Est. Annual Harvest", f"{row['estimated_annual_harvest_m3']:,.2f} m³")
        f2.metric("Usable Annual Supply", f"{row['usable_annual_supply_m3']:,.2f} m³")
        f3.metric("Est. Annual Demand", f"{row['estimated_annual_demand_m3']:,.2f} m³")
        f4.metric("Water-Demand Gap", f"{row['water_demand_gap_m3']:,.2f} m³")
        f5.metric("Demand Coverage", f"{row['demand_coverage_pct']:,.2f}%")

        st.caption(
            f"Roof Condition: **{row['roof_condition']}** · Occupancy: **{int(row['occupancy_persons']):,} persons** · "
            f"Daily Non-Potable Demand: **{row['daily_nonpotable_demand_m3']:.3f} m³/day**"
        )

        st.subheader("Catchment-to-Use Water-Balance Breakdown")
        st.write(
            f"- **Estimated annual harvesting potential** = `{row['roof_area_m2']:,.2f} × {row['annual_rainfall_mm']:,.1f} × "
            f"{row['runoff_coefficient']:.3f} × {row['collection_efficiency']:.3f} ÷ 1,000` = **{row['estimated_annual_harvest_m3']:,.2f} m³/year**"
        )
        st.write(
            f"- **Estimated annual demand** = `{row['daily_nonpotable_demand_m3']:.3f} × 365` = **{row['estimated_annual_demand_m3']:,.2f} m³/year**"
        )
        st.write(
            f"- **Usable annual supply** = `min({row['estimated_annual_harvest_m3']:,.2f}, {row['storage_capacity_m3']:,.2f} × 12)` = **{row['usable_annual_supply_m3']:,.2f} m³/year**"
        )
        st.write(
            f"- **Water-demand gap** = `max({row['estimated_annual_demand_m3']:,.2f} − {row['usable_annual_supply_m3']:,.2f}, 0)` = **{row['water_demand_gap_m3']:,.2f} m³/year**"
        )
        st.write(
            f"- **Demand coverage** = `{row['usable_annual_supply_m3']:,.2f} ÷ {row['estimated_annual_demand_m3']:,.2f} × 100` = **{row['demand_coverage_pct']:,.2f}%**"
        )

        st.subheader("Building-Specific Recommendations")
        for title, body in generate_building_recommendations(
            roof_area_m2=float(row["roof_area_m2"]),
            annual_rainfall_mm=float(row["annual_rainfall_mm"]),
            runoff_coefficient=float(row["runoff_coefficient"]),
            collection_efficiency=float(row["collection_efficiency"]),
            storage_capacity_m3=float(row["storage_capacity_m3"]),
            predicted_harvest_m3=float(row["estimated_annual_harvest_m3"]),
            annual_demand_m3=float(row["estimated_annual_demand_m3"]),
            roof_condition=str(row["roof_condition"]),
        ):
            st.markdown(f"**{title}** — {body}")

elif page == "Potential Analysis":
    st.title("Potential Analysis")
    data = filtered_data()
    if data.empty:
        st.warning("No records match the selected filters.")
    else:
        top_n = st.slider("Number of buildings in ranking comparisons", 5, 30, 10)

        col_high, col_low = st.columns(2)
        with col_high:
            top = data.nlargest(top_n, "estimated_annual_harvest_m3")
            fig_top = px.bar(
                top.sort_values("estimated_annual_harvest_m3"),
                x="estimated_annual_harvest_m3",
                y="building_name",
                orientation="h",
                title=f"Top {top_n} High-Potential Buildings",
                labels={"estimated_annual_harvest_m3": "Harvest (m³/year)", "building_name": "Building"},
                color_discrete_sequence=[TEAL],
            )
            st.plotly_chart(fig_top, use_container_width=True)
        with col_low:
            low = data.nsmallest(top_n, "estimated_annual_harvest_m3")
            fig_low = px.bar(
                low.sort_values("estimated_annual_harvest_m3", ascending=False),
                x="estimated_annual_harvest_m3",
                y="building_name",
                orientation="h",
                title=f"Bottom {top_n} Low-Potential Buildings",
                labels={"estimated_annual_harvest_m3": "Harvest (m³/year)", "building_name": "Building"},
                color_discrete_sequence=[AMBER],
            )
            st.plotly_chart(fig_low, use_container_width=True)

        c1, c2 = st.columns(2)
        with c1:
            campus = data.groupby("campus_name", as_index=False).agg(
                harvest=("estimated_annual_harvest_m3", "sum"),
                avg_rainfall=("annual_rainfall_mm", "mean"),
                avg_roof=("roof_area_m2", "mean"),
                avg_coverage=("demand_coverage_pct", "mean"),
            )
            fig_c = px.bar(
                campus.sort_values("harvest", ascending=False),
                x="campus_name",
                y="harvest",
                title="Campus-Wise Annual Harvesting Potential",
                labels={"harvest": "Harvest (m³/year)", "campus_name": "Campus"},
                color_discrete_sequence=[NAVY],
            )
            fig_c.update_layout(xaxis_tickangle=-25)
            st.plotly_chart(fig_c, use_container_width=True)
        with c2:
            fig_cov = px.bar(
                campus.sort_values("avg_coverage", ascending=False),
                x="campus_name",
                y="avg_coverage",
                title="Campus-Wise Mean Demand Coverage (%)",
                labels={"avg_coverage": "Mean Coverage (%)", "campus_name": "Campus"},
                color_discrete_sequence=[GREEN],
            )
            fig_cov.update_layout(xaxis_tickangle=-25)
            st.plotly_chart(fig_cov, use_container_width=True)

        c3, c4 = st.columns(2)
        with c3:
            fig_rain = px.box(
                data,
                x="campus_name",
                y="annual_rainfall_mm",
                title="Annual Rainfall Distribution by Campus (mm)",
                labels={"campus_name": "Campus", "annual_rainfall_mm": "Annual Rainfall (mm)"},
                color_discrete_sequence=[TEAL],
            )
            fig_rain.update_layout(xaxis_tickangle=-25)
            st.plotly_chart(fig_rain, use_container_width=True)
        with c4:
            fig_scatter = px.scatter(
                data,
                x="roof_area_m2",
                y="estimated_annual_harvest_m3",
                color="building_type",
                hover_name="building_name",
                hover_data=["campus_name", "annual_rainfall_mm", "demand_coverage_pct"],
                title="Roof Area vs. Annual Harvesting Potential",
                labels={"roof_area_m2": "Roof Area (m²)", "estimated_annual_harvest_m3": "Harvest (m³/year)"},
            )
            st.plotly_chart(fig_scatter, use_container_width=True)

elif page == "ML Prediction":
    st.title("ML Prediction")
    st.write("Predict annual rooftop rainwater harvesting potential using the trained Random Forest Regressor.")

    if model_error:
        st.error(model_error)
    else:
        with st.form("prediction_form"):
            c1, c2, c3 = st.columns(3)
            roof = c1.number_input("Roof area (m²)", min_value=1.0, max_value=100000.0, value=1200.0, step=50.0)
            rain = c2.number_input("Annual rainfall (mm)", min_value=1.0, max_value=10000.0, value=950.0, step=25.0)
            storage = c3.number_input("Storage capacity (m³)", min_value=0.1, max_value=50000.0, value=60.0, step=5.0)

            c4, c5, c6 = st.columns(3)
            runoff = c4.number_input("Runoff coefficient (0.05 – 1.00)", min_value=0.05, max_value=1.0, value=0.82, step=0.01)
            efficiency = c5.number_input("Collection efficiency (0.05 – 1.00)", min_value=0.05, max_value=1.0, value=0.88, step=0.01)
            daily_demand = c6.number_input("Optional daily demand (m³/day, 0 to skip)", min_value=0.0, max_value=5000.0, value=8.0, step=0.5)

            submitted = st.form_submit_button("Predict Annual Harvest", type="primary")

        if submitted:
            if not all(np.isfinite([roof, rain, runoff, efficiency, storage])) or roof <= 0 or rain <= 0 or storage <= 0:
                st.error("All numerical inputs must be positive finite values.")
            else:
                values = pd.DataFrame([[roof, rain, runoff, efficiency, storage]], columns=MODEL_FEATURES)
                result = float(model.predict(values)[0])
                formula = roof * rain * runoff * efficiency / 1000.0
                usable_proxy = min(result, storage * 12.0)

                r1, r2, r3 = st.columns(3)
                r1.metric("Random Forest Prediction", f"{result:,.2f} m³/year")
                r2.metric("Theoretical Formula Reference", f"{formula:,.2f} m³/year")
                r3.metric("Indicative Usable Supply (min with 12× tank)", f"{usable_proxy:,.2f} m³/year")

                st.write(
                    f"**Explanation:** For a **{roof:,.1f} m²** roof receiving **{rain:,.1f} mm/year** of rainfall "
                    f"with runoff coefficient **{runoff:.2f}** and collection efficiency **{efficiency:.2f}**, "
                    f"the trained Random Forest predicts **{result:,.2f} m³/year** "
                    f"(difference from exact formula: {result - formula:+,.2f} m³/year)."
                )
                if daily_demand > 0:
                    ann_demand = daily_demand * 365.0
                    cov = (usable_proxy / ann_demand) * 100.0
                    gap = max(ann_demand - usable_proxy, 0.0)
                    st.write(
                        f"**Demand Planning Check:** Against an annual non-potable demand of **{ann_demand:,.1f} m³/year**, "
                        f"indicative usable supply covers **{cov:.1f}%** with an annual gap of **{gap:,.1f} m³/year**."
                    )

    st.subheader("Preserved Model Evaluation Metrics")
    show_metrics()
    st.caption("Feature order passed to model: " + ", ".join(MODEL_FEATURES))

elif page == "Recommendation System":
    st.title("Recommendation System")
    st.write("Practical, rule-based engineering recommendations derived from building inputs, water-balance outputs, and portfolio screening.")

    st.subheader("Interactive Building & Scenario Recommender")
    mode = st.radio("Select input source", ["Existing Building from Dataset", "Custom Building Parameters"], horizontal=True)

    if mode == "Existing Building from Dataset":
        options = df.apply(lambda r: f"{r['building_id']} — {r['building_name']} ({r['campus_name']})", axis=1).tolist()
        chosen = st.selectbox("Choose building", options)
        b_id = chosen.split(" — ")[0]
        row = df.loc[df["building_id"] == b_id].iloc[0]
        recs = generate_building_recommendations(
            roof_area_m2=float(row["roof_area_m2"]),
            annual_rainfall_mm=float(row["annual_rainfall_mm"]),
            runoff_coefficient=float(row["runoff_coefficient"]),
            collection_efficiency=float(row["collection_efficiency"]),
            storage_capacity_m3=float(row["storage_capacity_m3"]),
            predicted_harvest_m3=float(row["estimated_annual_harvest_m3"]),
            annual_demand_m3=float(row["estimated_annual_demand_m3"]),
            roof_condition=str(row["roof_condition"]),
        )
    else:
        c1, c2, c3 = st.columns(3)
        r_area = c1.number_input("Roof area (m²)", min_value=1.0, max_value=100000.0, value=1850.0, step=50.0)
        r_rain = c2.number_input("Annual rainfall (mm)", min_value=1.0, max_value=10000.0, value=1180.0, step=25.0)
        r_stor = c3.number_input("Storage capacity (m³)", min_value=0.1, max_value=50000.0, value=45.0, step=5.0)
        c4, c5, c6, c7 = st.columns(4)
        r_runoff = c4.number_input("Runoff coefficient", min_value=0.05, max_value=1.0, value=0.87, step=0.01)
        r_eff = c5.number_input("Collection efficiency", min_value=0.05, max_value=1.0, value=0.89, step=0.01)
        r_dem = c6.number_input("Annual demand (m³/year)", min_value=1.0, max_value=500000.0, value=4500.0, step=100.0)
        r_cond = c7.selectbox("Roof condition", ["Good", "Fair", "Needs Maintenance"])

        if model is not None:
            pred_h = float(model.predict(pd.DataFrame([[r_area, r_rain, r_runoff, r_eff, r_stor]], columns=MODEL_FEATURES))[0])
        else:
            pred_h = r_area * r_rain * r_runoff * r_eff / 1000.0
        recs = generate_building_recommendations(
            roof_area_m2=r_area,
            annual_rainfall_mm=r_rain,
            runoff_coefficient=r_runoff,
            collection_efficiency=r_eff,
            storage_capacity_m3=r_stor,
            predicted_harvest_m3=pred_h,
            annual_demand_m3=r_dem,
            roof_condition=r_cond,
        )

    for title, body in recs:
        st.markdown(f"**{title}:** {body}")

    st.divider()
    st.subheader("Campus-Wide Portfolio Screening")
    maintenance = df[df["roof_condition"] == "Needs Maintenance"].sort_values("roof_area_m2", ascending=False)
    high_potential = df.nlargest(10, "estimated_annual_harvest_m3")
    high_gap = df.nlargest(10, "water_demand_gap_m3")
    storage_limited = df[df["storage_capacity_m3"] * 12 < df["estimated_annual_harvest_m3"]].sort_values(
        "estimated_annual_harvest_m3", ascending=False
    )

    tab1, tab2, tab3, tab4 = st.tabs(
        [
            f"Roof Maintenance ({len(maintenance):,})",
            "High Potential (Top 10)",
            "Largest Demand Gaps (Top 10)",
            f"Storage-Constrained ({len(storage_limited):,})",
        ]
    )
    with tab1:
        st.dataframe(
            maintenance[["building_id", "building_name", "campus_name", "roof_area_m2", "roof_condition", "estimated_annual_harvest_m3"]].head(25),
            use_container_width=True,
            hide_index=True,
        )
    with tab2:
        st.dataframe(
            high_potential[["building_id", "building_name", "campus_name", "roof_area_m2", "annual_rainfall_mm", "estimated_annual_harvest_m3"]],
            use_container_width=True,
            hide_index=True,
        )
    with tab3:
        st.dataframe(
            high_gap[["building_id", "building_name", "campus_name", "estimated_annual_demand_m3", "usable_annual_supply_m3", "water_demand_gap_m3"]],
            use_container_width=True,
            hide_index=True,
        )
    with tab4:
        st.dataframe(
            storage_limited[["building_id", "building_name", "campus_name", "estimated_annual_harvest_m3", "storage_capacity_m3", "usable_annual_supply_m3"]].head(25),
            use_container_width=True,
            hide_index=True,
        )

elif page == "About and Data":
    st.title("About and Data")
    st.subheader("Project Introduction & Objectives")
    st.write(
        "The **AI-Based Rainwater Harvesting Recommendation System** is a final-year engineering decision-support platform "
        "designed to analyze building-wise rooftop harvesting potential, predict annual harvesting volumes with a trained Random Forest Regressor, "
        "and generate actionable engineering recommendations."
    )
    st.markdown(
        """
        1. **Analysis:** Evaluate catchment area, rainfall, runoff losses, storage capacity, and non-potable water demand across buildings and campuses.
        2. **Prediction:** Predict estimated annual rainwater harvesting volume (`m³/year`) from five physical building/climatic features.
        3. **Recommendation:** Identify limiting factors, tank sizing constraints, roof maintenance priorities, and demand-coverage interventions.
        """
    )

    st.subheader("Dataset Description & Coverage")
    st.info(
        f"The institutional building dataset contains {len(df):,} building records across "
        f"{df['campus_name'].nunique()} university campuses and {df['building_type'].nunique()} building categories."
    )

    st.subheader("Water-Balance Equations & Definitions")
    st.latex(r"\text{Estimated Annual Harvest } (H) = \frac{\text{Roof Area} \times \text{Annual Rainfall} \times C_r \times E_c}{1000}")
    st.markdown(
        """
        - **Estimated Annual Harvesting Potential (`m³/year`):** Gross rooftop rainwater captured after runoff and collection efficiency losses.
        - **Estimated Annual Demand (`m³/year`):** `daily_nonpotable_demand_m3 × 365`.
        - **Usable Annual Supply (`m³/year`):** `min(estimated_annual_harvest_m3, storage_capacity_m3 × 12)` — bounded by tank turnover.
        - **Water-Demand Gap (`m³/year`):** `max(estimated_annual_demand_m3 − usable_annual_supply_m3, 0)`.
        - **Demand Coverage (`%`):** `usable_annual_supply_m3 ÷ estimated_annual_demand_m3 × 100` (uncapped).
        """
    )

    st.subheader("Machine Learning Model & Evaluation Report")
    st.write(
        "Algorithm: `RandomForestRegressor` (`n_estimators=400`, `max_depth=16`, `min_samples_leaf=1`, `random_state=42`) · "
        "80:20 train-test split (`1,440` train / `360` test) · Target: `estimated_annual_harvest_m3`."
    )
    show_metrics()

    st.subheader("Engineering Assumptions & Scope")
    st.markdown(
        """
        - `storage_capacity_m3 × 12` is a simplified annual turnover proxy, not a daily rainfall-runoff tank simulation.
        - Demand coverage percentage (`usable_annual_supply_m3 ÷ estimated_annual_demand_m3 × 100`) is reported uncapped to reflect surplus capacity relative to non-potable demand.
        - Operational deployment requires site-level roof surveys, daily rainfall intensity curves, first-flush diversion design, and water-quality testing.
        """
    )

    st.download_button(
        "Download Full Dataset (CSV)",
        data=df.to_csv(index=False).encode("utf-8"),
        file_name="rainwater_building_dataset.csv",
        mime="text/csv",
    )
