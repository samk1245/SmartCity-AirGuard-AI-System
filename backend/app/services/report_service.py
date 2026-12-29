import csv
import io
from datetime import datetime
from typing import Any, Dict, List, Optional


def _pdf_escape(text: str) -> str:
    """Escape special characters for PDF literal strings."""
    return (
        text.replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
        .encode("latin-1", "replace")
        .decode("latin-1")
    )


def build_environmental_csv(
    city_name: str,
    report_type: str,
    trend_data: List[Dict[str, Any]],
    city_comparisons: Optional[List[Dict[str, Any]]] = None,
) -> str:
    """Generate a CPCB-formatted CSV report from real database trend records."""
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Period",
        "City",
        "Report_Type",
        "Avg_AQI",
        "Min_AQI",
        "Max_AQI",
        "Avg_PM25_ugm3",
        "Avg_PM10_ugm3",
        "Avg_NO2_ugm3",
        "Sample_Count",
    ])
    for row in trend_data:
        writer.writerow([
            row.get("period", ""),
            city_name,
            report_type,
            row.get("avg_aqi", ""),
            row.get("min_aqi", ""),
            row.get("max_aqi", ""),
            row.get("avg_pm25", ""),
            row.get("avg_pm10", ""),
            row.get("avg_no2", ""),
            row.get("sample_count", ""),
        ])

    if city_comparisons:
        writer.writerow([])
        writer.writerow(["CITY_COMPARISON", "State", "Avg_AQI", "Avg_PM25", "Avg_PM10", "Avg_NO2", "Category"])
        for c in city_comparisons:
            writer.writerow([
                c.get("city", ""),
                c.get("state", ""),
                c.get("average_aqi", ""),
                c.get("avg_pm25", ""),
                c.get("avg_pm10", ""),
                c.get("avg_no2", ""),
                c.get("category", ""),
            ])

    return output.getvalue()


def build_environmental_pdf(
    city_name: str,
    report_type: str,
    summary_stats: Dict[str, Any],
    trend_data: List[Dict[str, Any]],
    date_range_label: Optional[str] = None,
    compliance_summary: Optional[Dict[str, Any]] = None,
    trend_summary: Optional[Dict[str, Any]] = None,
    city_comparisons: Optional[List[Dict[str, Any]]] = None,
    data_sources: Optional[Dict[str, int]] = None,
) -> bytes:
    """
    Generate a clean, multi-page compliant PDF 1.4 environmental report
    without external native dependencies.
    """
    lines: List[str] = []
    lines.append("SMART CITY AIRGUARD AI - ENVIRONMENTAL ANALYTICS REPORT")
    lines.append(f"Scope: {city_name}   |   Report Type: {report_type.upper()}")
    if date_range_label:
        lines.append(f"Date Range: {date_range_label}")
    lines.append(f"Generated At (UTC): {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')}")
    if data_sources:
        src_text = ", ".join(f"{k}: {v} rows" for k, v in data_sources.items())
        lines.append(f"Data Source Attribution: {src_text}")
    lines.append("-" * 78)
    lines.append("1. POLLUTANT SUMMARY STATISTICS (CPCB NAQI STANDARD)")

    for key in ["aqi", "pm25", "pm10", "no2", "so2", "co", "o3"]:
        st = summary_stats.get(key)
        if st:
            lines.append(
                f"  {key.upper():<6} | Mean: {st.get('mean', '-'):>6} | "
                f"Min: {st.get('min', '-'):>6} | Max: {st.get('max', '-'):>6} | "
                f"Median: {st.get('median', '-'):>6} | Std: {st.get('std', '-'):>5}"
            )

    if compliance_summary:
        lines.append("-" * 78)
        lines.append("2. THRESHOLD COMPLIANCE & TREND OVERVIEW")
        lines.append(
            f"  Days Evaluated: {compliance_summary.get('total_days', 0)} | "
            f"Clean Air (AQI<=100): {compliance_summary.get('clean_air_days', 0)} "
            f"({compliance_summary.get('clean_air_percent', 0)}%)"
        )
        lines.append(
            f"  PM2.5 > 60 ug/m3 Days: {compliance_summary.get('pm25_exceed_days', 0)} | "
            f"PM10 > 100 ug/m3 Days: {compliance_summary.get('pm10_exceed_days', 0)}"
        )
        if trend_summary:
            lines.append(
                f"  Trend Direction: {str(trend_summary.get('direction', '')).upper()} "
                f"({trend_summary.get('change_percent', 0):+.1f}% vs prior half)"
            )
            lines.append(
                f"  Peak Period: {trend_summary.get('peak_period')} (AQI {trend_summary.get('peak_avg_aqi')}) | "
                f"Cleanest: {trend_summary.get('cleanest_period')} (AQI {trend_summary.get('cleanest_avg_aqi')})"
            )

    if city_comparisons:
        lines.append("-" * 78)
        lines.append("3. MULTI-CITY COMPARISON SNAPSHOT")
        lines.append("  City              Avg AQI   PM2.5     PM10      NO2       Category")
        lines.append("  " + "-" * 74)
        for c in city_comparisons:
            lines.append(
                f"  {str(c.get('city', ''))[:16]:<17} "
                f"{str(c.get('average_aqi', '-')):<9} "
                f"{str(c.get('avg_pm25', '-')):<9} "
                f"{str(c.get('avg_pm10', '-')):<9} "
                f"{str(c.get('avg_no2', '-')):<9} "
                f"{c.get('category', '-')}"
            )

    lines.append("-" * 78)
    lines.append("PERIODIC AIR QUALITY OBSERVATIONS (LATEST 45 PERIODS)")
    lines.append("  Period          Avg AQI   Min AQI   Max AQI   PM2.5     PM10      Samples")
    lines.append("  " + "-" * 74)
    for row in trend_data[-45:]:
        period = str(row.get("period", ""))[:14]
        avg_aqi = str(row.get("avg_aqi", "-"))
        min_aqi = str(row.get("min_aqi", "-"))
        max_aqi = str(row.get("max_aqi", "-"))
        pm25 = str(row.get("avg_pm25") if row.get("avg_pm25") is not None else "-")
        pm10 = str(row.get("avg_pm10") if row.get("avg_pm10") is not None else "-")
        cnt = str(row.get("sample_count", "-"))
        lines.append(
            f"  {period:<15} {avg_aqi:<9} {min_aqi:<9} {max_aqi:<9} {pm25:<9} {pm10:<9} {cnt}"
        )

    lines.append("-" * 78)
    lines.append("Note: Generated from SmartCity AirGuard AI database records.")
    lines.append("Bundled baseline records are synthetic/sample datasets unless uploaded/live.")

    page_size = 48
    pages_lines = [lines[i : i + page_size] for i in range(0, len(lines), page_size)] or [["No data available."]]

    objects: List[bytes] = []
    page_obj_ids = []
    content_obj_ids = []
    next_id = 4
    for _ in pages_lines:
        page_obj_ids.append(next_id)
        content_obj_ids.append(next_id + 1)
        next_id += 2

    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    kids_str = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids_str}] /Count {len(page_obj_ids)} >>\nendobj\n".encode("ascii"))
    objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n")

    for idx, page_lines in enumerate(pages_lines):
        pid = page_obj_ids[idx]
        cid = content_obj_ids[idx]
        stream_cmds = ["BT", "/F1 9 Tf", "40 800 Td", "14 TL"]
        for line_idx, line in enumerate(page_lines):
            escaped = _pdf_escape(line)
            if line_idx == 0:
                stream_cmds.append(f"({escaped}) Tj")
            else:
                stream_cmds.append(f"T* ({escaped}) Tj")
        stream_cmds.append("ET")
        stream_bytes = "\n".join(stream_cmds).encode("latin-1", "replace")

        objects.append(
            f"{pid} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>\nendobj\n".encode("ascii")
        )
        objects.append(
            f"{cid} 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream\nendobj\n"
        )

    pdf_buffer = io.BytesIO()
    pdf_buffer.write(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(pdf_buffer.tell())
        pdf_buffer.write(obj)

    xref_pos = pdf_buffer.tell()
    pdf_buffer.write(f"xref\n0 {len(offsets)}\n".encode("ascii"))
    pdf_buffer.write(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        pdf_buffer.write(f"{off:010d} 00000 n \n".encode("ascii"))

    pdf_buffer.write(
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return pdf_buffer.getvalue()
