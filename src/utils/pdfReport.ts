import { jsPDF } from 'jspdf';
import { formatVolume } from '../services/waterBalance';
import { BuildingRecord, PredictionResult, RecommendationItem, VolumeUnit } from '../types/rwh';
import { formatNumber } from './dataLoader';

export function exportBuildingPdfReport(
  building: BuildingRecord,
  livePrediction: PredictionResult | null,
  recommendations: RecommendationItem[],
  unit: VolumeUnit = 'litres'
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

  // Top Header Banner (Blue engineering header)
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
    `Building Rainwater Assessment Report  |  ${building.building_id} - ${building.building_name}`,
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
  doc.text('1. Building Profile & Rooftop Details', margin, y);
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
      'Daily Water Need',
      `${formatVolume(building.daily_nonpotable_demand_m3, unit, 2)}/day`,
    ],
    [
      'Size of Rooftop',
      `${formatNumber(building.roof_area_m2, 1)} m²`,
      'Average Yearly Rain',
      `${formatNumber(building.annual_rainfall_mm, 1)} mm/yr`,
    ],
    [
      'Roof Runoff Factor',
      building.runoff_coefficient.toFixed(3),
      'Collection Efficiency',
      `${(building.collection_efficiency * 100).toFixed(1)}%`,
    ],
    [
      'Available Tank Size',
      formatVolume(building.storage_capacity_m3, unit, 1),
      'Yearly Tank Limit (12x)',
      `${formatVolume(building.storage_capacity_m3 * 12, unit, 1)}/yr`,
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
    doc.text(v2, margin + contentWidth * 0.52 + 118, y);
    y += 17;
  }

  y += 10;

  // Section 2: Rainwater Collection & Water-Balance Summary
  ensureSpace(155);
  doc.setTextColor(23, 54, 93);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. Yearly Rainwater Potential & Water-Needs Summary', margin, y);
  y += 8;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  const harvestM3 = livePrediction
    ? livePrediction.balance.predictedHarvestM3
    : building.estimated_annual_harvest_m3;
  const usableM3 = livePrediction
    ? livePrediction.balance.usableSupplyM3
    : building.usable_annual_supply_m3;
  const demandM3 = livePrediction
    ? livePrediction.balance.annualDemandM3
    : building.estimated_annual_demand_m3;
  const gapM3 = livePrediction
    ? livePrediction.balance.waterDemandGapM3
    : building.water_demand_gap_m3;
  const coveragePct = livePrediction
    ? livePrediction.balance.demandCoveragePct
    : building.demand_coverage_pct;

  // Highlighted blue prediction summary box
  doc.setFillColor(239, 246, 255); // #EFF6FF
  doc.setDrawColor(147, 197, 253); // #93C5FD
  doc.roundedRect(margin, y, contentWidth, 68, 6, 6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(29, 78, 216);
  doc.text('RAINWATER COLLECTED / YEAR', margin + 14, y + 18);
  doc.text('WATER AVAILABLE FOR USE', margin + contentWidth * 0.37, y + 18);
  doc.text('WATER NEEDS MET', margin + contentWidth * 0.72, y + 18);

  doc.setFontSize(13.5);
  doc.setTextColor(23, 54, 93);
  doc.text(`${formatVolume(harvestM3, unit, 1)}/yr`, margin + 14, y + 40);
  doc.text(`${formatVolume(usableM3, unit, 1)}/yr`, margin + contentWidth * 0.37, y + 40);
  doc.text(`${coveragePct.toFixed(1)}%`, margin + contentWidth * 0.72, y + 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const sourceNote = livePrediction
    ? `Live trained model prediction (${livePrediction.modelName} from ${livePrediction.artifactFile})`
    : `Dataset water-balance estimate · Additional water required: ${formatVolume(gapM3, unit, 1)}/yr`;
  doc.text(sourceNote, margin + 14, y + 57);

  y += 84;

  const balanceRows: Array<[string, string]> = [
    [
      'Rainwater you could collect per year',
      `${formatVolume(harvestM3, unit, 2)} (${formatNumber(harvestM3, 2)} m³/year)`,
    ],
    [
      'Yearly non-drinking water requirement',
      `${formatVolume(demandM3, unit, 2)} (${formatNumber(demandM3, 2)} m³/year)`,
    ],
    [
      'Water available for use (simplified 12x tank turnover estimate)',
      `${formatVolume(usableM3, unit, 2)} (${formatNumber(usableM3, 2)} m³/year)`,
    ],
    [
      'Additional water required from other sources',
      `${formatVolume(gapM3, unit, 2)} (${formatNumber(gapM3, 2)} m³/year)`,
    ],
    ['Percentage of water needs met', `${coveragePct.toFixed(2)}%`],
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

  // Section 3: Practical Recommendations Summary
  ensureSpace(60);
  doc.setTextColor(23, 54, 93);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('3. Practical Recommendations', margin, y);
  y += 8;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  recommendations.forEach((rec, index) => {
    const problemLines = doc.splitTextToSize(`What is happening: ${rec.problem}`, contentWidth - 14);
    const whyLines = doc.splitTextToSize(`Why it matters: ${rec.whyItMatters}`, contentWidth - 14);
    const actionLines = doc.splitTextToSize(`Action you can take: ${rec.action}`, contentWidth - 14);
    const blockHeight =
      20 + (problemLines.length + whyLines.length + actionLines.length) * 12 + 16;
    ensureSpace(blockHeight);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 54, 93);
    doc.text(`${index + 1}. ${rec.title}`, margin, y);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(29, 78, 216);
    doc.text(`[${rec.priority} Priority]`, pageWidth - margin, y, { align: 'right' });
    y += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(51, 65, 85);
    doc.text(problemLines, margin + 10, y);
    y += problemLines.length * 12 + 2;

    doc.setTextColor(71, 85, 105);
    doc.text(whyLines, margin + 10, y);
    y += whyLines.length * 12 + 2;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 118, 110);
    doc.text(actionLines, margin + 10, y);
    y += actionLines.length * 12 + 12;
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
