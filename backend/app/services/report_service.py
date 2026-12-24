import csv
import io
from datetime import datetime
from typing import Any, Dict, List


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
    return output.getvalue()


def build_environmental_pdf(
    city_name: str,
    report_type: str,
    summary_stats: Dict[str, Any],
    trend_data: List[Dict[str, Any]],
) -> bytes:
    """
    Generate a clean, multi-page compliant PDF 1.4 environmental report
    without external native dependencies.
    """
    lines: List[str] = []
    lines.append("SMART CITY AIRGUARD AI - ENVIRONMENTAL COMPLIANCE REPORT")
    lines.append(f"Target City: {city_name}   |   Report Type: {report_type.upper()}")
    lines.append(f"Generated At (UTC): {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')}")
    lines.append("-" * 78)
    lines.append("1. EXECUTIVE SUMMARY STATISTICS (CPCB NAQI STANDARD)")

    for key in ["aqi", "pm25", "pm10", "no2", "so2", "co", "o3"]:
        st = summary_stats.get(key)
        if st:
            lines.append(
                f"  {key.upper():<6} | Mean: {st.get('mean', '-'):>6} | "
                f"Min: {st.get('min', '-'):>6} | Max: {st.get('max', '-'):>6} | "
                f"Median: {st.get('median', '-'):>6}"
            )

    lines.append("-" * 78)
    lines.append("2. PERIODIC AIR QUALITY OBSERVATIONS")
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
    lines.append("Source: SmartCity AirGuard AI Telemetry & Historical Database")

    # Paginate lines (max 48 lines per A4 page)
    page_size = 48
    pages_lines = [lines[i : i + page_size] for i in range(0, len(lines), page_size)] or [["No data available."]]

    objects: List[bytes] = []

    # 1: Catalog, 2: Pages, 3: Font (Courier for clean tabular alignment)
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
