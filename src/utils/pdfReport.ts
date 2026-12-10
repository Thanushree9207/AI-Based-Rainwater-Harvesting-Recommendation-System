import { jsPDF } from 'jspdf';
import { BuildingRecord, PredictionResult, RecommendationItem } from '../types/rwh';
import { formatNumber } from './dataLoader';

export function exportBuildingPdfReport(
  building: BuildingRecord,
  prediction: PredictionResult,
  recommendations: RecommendationItem[]
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 46;
    }
  };

  // Top Header Banner (Navy -> Blue engineering header)
  doc.setFillColor(23, 54, 93); // #17365D
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setFillColor(29, 78, 216); // #1D4ED8
  doc.rect(0, 80, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('AI-Based Rainwater Harvesting Recommendation System', margin, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(219, 234, 254);
  doc.text(
    `Building Technical Assessment Report  |  ${building.building_id} — ${building.building_name}`,
    margin,
    54
  );
  doc.text(
    `Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`,
    margin,
    69
  );

  y = 110;

  // Section 1: Building Profile & Physical Parameters
  doc.setTextColor(23, 54, 93);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Building Profile & Catchment Parameters', margin, y);
  y += 8;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 18;

  const specPairs: Array<[string, string, string, string]> = [
    ['Building ID', building.building_id, 'Building Name', building.building_name],
    ['Campus', building.campus_name, 'Campus Zone', building.campus_zone],
    ['Building Type', building.building_type, 'Roof Condition', building.roof_condition],
    [
      'Occupancy',
      `${formatNumber(building.occupancy_persons)} persons`,
      'Daily Non-Potable Demand',
      `${building.daily_nonpotable_demand_m3.toFixed(2)} m³/day`,
    ],
    [
      'Roof Area',
      `${formatNumber(building.roof_area_m2, 1)} m²`,
      'Annual Rainfall',
      `${formatNumber(building.annual_rainfall_mm, 1)} mm/yr`,
    ],
    [
      'Runoff Coefficient',
      building.runoff_coefficient.toFixed(3),
      'Collection Efficiency',
      building.collection_efficiency.toFixed(3),
    ],
    [
      'Storage Tank Capacity',
      `${formatNumber(building.storage_capacity_m3, 1)} m³`,
      'Annual Turnover Limit (12x)',
      `${formatNumber(building.storage_capacity_m3 * 12, 1)} m³/yr`,
    ],
  ];

  doc.setFontSize(9.5);
  for (const [k1, v1, k2, v2] of specPairs) {
    ensureSpace(20);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`${k1}:`, margin, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(v1, margin + 108, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`${k2}:`, margin + contentWidth * 0.52, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(v2, margin + contentWidth * 0.52 + 126, y);
    y += 17;
  }

  y += 10;

  // Section 2: ML Model Prediction & Water-Balance Summary
  ensureSpace(150);
  doc.setTextColor(23, 54, 93);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. Random Forest Model Prediction & Water-Balance Summary', margin, y);
  y += 8;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  // Highlighted blue prediction summary box
  doc.setFillColor(239, 246, 255); // #EFF6FF
  doc.setDrawColor(147, 197, 253); // #93C5FD
  doc.roundedRect(margin, y, contentWidth, 66, 6, 6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(29, 78, 216);
  doc.text('RANDOM FOREST PREDICTED HARVEST', margin + 14, y + 18);
  doc.text('DATASET FORMULA HARVEST', margin + contentWidth * 0.36, y + 18);
  doc.text('USABLE ANNUAL SUPPLY', margin + contentWidth * 0.7, y + 18);

  doc.setFontSize(14);
  doc.setTextColor(23, 54, 93);
  doc.text(`${formatNumber(prediction.predictedAnnualHarvestM3, 2)} m³/yr`, margin + 14, y + 40);
  doc.text(
    `${formatNumber(building.estimated_annual_harvest_m3, 2)} m³/yr`,
    margin + contentWidth * 0.36,
    y + 40
  );
  doc.text(
    `${formatNumber(building.usable_annual_supply_m3, 2)} m³/yr`,
    margin + contentWidth * 0.7,
    y + 40
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Ensemble SD: ±${formatNumber(prediction.treeStdDevM3, 1)} m³/yr  |  Delta vs. formula: ${
      prediction.differenceM3 >= 0 ? '+' : ''
    }${formatNumber(prediction.differenceM3, 2)} m³/yr`,
    margin + 14,
    y + 56
  );

  y += 84;

  const balanceRows: Array<[string, string]> = [
    [
      'Estimated Annual Harvesting Potential',
      `${formatNumber(building.roof_area_m2, 1)} × ${formatNumber(building.annual_rainfall_mm, 1)} × ${building.runoff_coefficient.toFixed(3)} × ${building.collection_efficiency.toFixed(3)} ÷ 1,000 = ${formatNumber(building.estimated_annual_harvest_m3, 2)} m³/year`,
    ],
    [
      'Estimated Annual Non-Potable Demand',
      `${building.daily_nonpotable_demand_m3.toFixed(3)} m³/day × 365 = ${formatNumber(building.estimated_annual_demand_m3, 2)} m³/year`,
    ],
    [
      'Usable Annual Supply (12x Turnover)',
      `min(${formatNumber(building.estimated_annual_harvest_m3, 2)}, ${formatNumber(building.storage_capacity_m3, 2)} × 12) = ${formatNumber(building.usable_annual_supply_m3, 2)} m³/year`,
    ],
    [
      'Water-Demand Gap',
      `max(${formatNumber(building.estimated_annual_demand_m3, 2)} - ${formatNumber(building.usable_annual_supply_m3, 2)}, 0) = ${formatNumber(building.water_demand_gap_m3, 2)} m³/year`,
    ],
    [
      'Demand Coverage Percentage',
      `${formatNumber(building.usable_annual_supply_m3, 2)} ÷ ${formatNumber(building.estimated_annual_demand_m3, 2)} × 100 = ${building.demand_coverage_pct.toFixed(2)}%`,
    ],
  ];

  for (const [label, eq] of balanceRows) {
    ensureSpace(28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(23, 54, 93);
    doc.text(label, margin, y);
    y += 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(eq, margin + 8, y);
    y += 15;
  }

  y += 8;

  // Section 3: Engineering Recommendations Summary
  ensureSpace(60);
  doc.setTextColor(23, 54, 93);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('3. Engineering Recommendation Summary', margin, y);
  y += 8;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  recommendations.forEach((rec, index) => {
    const rationaleLines = doc.splitTextToSize(rec.rationale, contentWidth - 14);
    const actionLines = doc.splitTextToSize(`Recommended Action: ${rec.action}`, contentWidth - 14);
    const blockHeight = 20 + rationaleLines.length * 12 + actionLines.length * 12 + 12;
    ensureSpace(blockHeight);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 54, 93);
    doc.text(`${index + 1}. ${rec.title}`, margin, y);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(29, 78, 216);
    doc.text(`[${rec.priority} Priority · ${rec.category}]`, pageWidth - margin, y, { align: 'right' });
    y += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(rationaleLines, margin + 10, y);
    y += rationaleLines.length * 12 + 3;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 118, 110);
    doc.text(actionLines, margin + 10, y);
    y += actionLines.length * 12 + 10;
  });

  // Page numbers in footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `AI-Based Rainwater Harvesting Recommendation System · ${building.building_id} · Page ${p} of ${totalPages}`,
      margin,
      pageHeight - 22
    );
  }

  doc.save(`${building.building_id}_RWH_Assessment_Report.pdf`);
}
