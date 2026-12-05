from __future__ import annotations

import csv
import html
import io
import subprocess
import tempfile
from pathlib import Path

EDGE_PATHS = [
    Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
    Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
]


def _escape_csv_cell(val) -> str:
    s = "" if val is None else str(val)
    if s and s[0] in ("=", "+", "-", "@"):
        return "'" + s
    return s


def build_csv_bom(headers: list[str], rows: list[list]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow([_escape_csv_cell(c) for c in row])
    return ("\ufeff" + buf.getvalue()).encode("utf-8")


def render_invoice_html(order_dict: dict, lang_mode: str = "bilingual") -> str:
    lines = order_dict.get("lines", [])
    version = order_dict.get("version", 1)
    diff = order_dict.get("diff") or {}
    total_rs = order_dict.get("total", "0")
    customer_name = html.escape(str(order_dict.get("customer_name") or "Customer"))
    customer_phone = html.escape(str(order_dict.get("customer_phone") or ""))
    payment = html.escape(str(order_dict.get("payment") or "cash"))
    delivery = html.escape(str(order_dict.get("delivery_date") or "today"))
    status = html.escape(str(order_dict.get("status") or "new"))

    rows_html = []
    for ln in lines:
        change = ln.get("change", "none")
        bg = "#FFFDF8"
        badge = ""
        text_dec = "none"
        if change == "changed":
            bg = "#FFF0C2"
            badge = '<span class="badge changed">CHANGED / تبدیل</span>'
        elif change == "added":
            bg = "#E4F2E7"
            badge = '<span class="badge added">ADDED / نیا</span>'
        elif change == "removed":
            bg = "#FDE4E1"
            badge = '<span class="badge removed">REMOVED / ہٹایا گیا</span>'
            text_dec = "line-through"

        qty_str = f"{ln.get('quantity')} {html.escape(str(ln.get('unit') or ''))}"
        if change == "changed" and ln.get("old_quantity"):
            qty_str = f"{ln.get('old_quantity')} → {qty_str}"

        name_en = html.escape(str(ln.get("name_en") or ""))
        name_ur = html.escape(str(ln.get("name_ur") or ""))

        rows_html.append(
            f"""
            <tr style="background:{bg};">
              <td style="text-decoration:{text_dec};">
                <strong>{name_en}</strong>
                {f'<div class="ur" dir="rtl" lang="ur">{name_ur}</div>' if name_ur else ''}
                {badge}
              </td>
              <td>{qty_str}</td>
              <td>Rs {ln.get('unit_price')}</td>
              <td style="text-decoration:{text_dec}; font-weight:700;">Rs {ln.get('line_total')}</td>
            </tr>
            """
        )

    delta_banner = ""
    if version >= 2 and diff.get("total_delta") is not None:
        delta = float(diff["total_delta"])
        sign = "+" if delta >= 0 else ""
        delta_banner = (
            f'<div class="delta-box">Updated Invoice v{version} • '
            f'Difference from previous version: <strong>{sign}Rs {delta:g}</strong></div>'
        )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    @page {{ size: A4; margin: 16mm; }}
    body {{
      font-family: "Segoe UI", Tahoma, Arial, sans-serif;
      color: #3B2A1A;
      background: #FFFDF8;
      margin: 0;
      padding: 0;
    }}
    .header {{
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #F4A21E;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }}
    .ur {{
      font-family: "Noto Naskh Arabic", "Tahoma", "Arial", sans-serif;
      direction: rtl;
      unicode-bidi: isolate;
      line-height: 1.85;
      font-size: 14px;
    }}
    .meta {{
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      background: #FFF8EC;
      border: 1px solid #EADBC8;
      border-radius: 12px;
      padding: 12px;
      margin-bottom: 16px;
      font-size: 13px;
    }}
    .delta-box {{
      background: #FFF0C2;
      color: #6E4B00;
      border: 1px solid #F0D88A;
      border-radius: 10px;
      padding: 10px 12px;
      margin-bottom: 14px;
      font-size: 13px;
    }}
    table {{
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
      font-size: 13px;
    }}
    th {{
      background: #F4A21E;
      color: #3B2A1A;
      text-align: left;
      padding: 10px;
    }}
    td {{
      padding: 10px;
      border-bottom: 1px solid #EADBC8;
      vertical-align: top;
    }}
    .badge {{
      display: inline-block;
      margin-top: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
    }}
    .changed {{ background: #F4A21E; color: #3B2A1A; }}
    .added {{ background: #B7DEC2; color: #1D5B31; }}
    .removed {{ background: #F3B8B2; color: #9A1F18; }}
    .total-box {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #FFF8EC;
      border: 2px solid #F4A21E;
      border-radius: 12px;
      padding: 14px 16px;
      font-size: 18px;
      font-weight: 700;
    }}
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 style="margin:0; font-size:22px;">Kiryana Dost — Invoice #{order_dict.get('id')} (v{version})</h1>
      <div class="ur" dir="rtl" lang="ur" style="font-size:18px; font-weight:700;">کریانہ دوست — بل رسید #{order_dict.get('id')}</div>
    </div>
    <div style="text-align:right; font-size:12px;">
      <div><strong>Status / کیفیت:</strong> {status}</div>
      <div><strong>Mode:</strong> {html.escape(lang_mode)}</div>
    </div>
  </div>

  <div class="meta">
    <div>
      <div><strong>Customer / گاہک:</strong> {customer_name}</div>
      <div><strong>Phone / فون:</strong> {customer_phone}</div>
    </div>
    <div>
      <div><strong>Payment / ادائیگی:</strong> {payment}</div>
      <div><strong>Delivery / ترسیل:</strong> {delivery}</div>
    </div>
  </div>

  {delta_banner}

  <table>
    <thead>
      <tr>
        <th>Item / آئٹم</th>
        <th>Qty / مقدار</th>
        <th>Unit Price / نرخ</th>
        <th>Line Total / کل</th>
      </tr>
    </thead>
    <tbody>
      {''.join(rows_html)}
    </tbody>
  </table>

  <div class="total-box">
    <span>Total Payable / کل واجب الادا رقم</span>
    <span>Rs {total_rs}</span>
  </div>
</body>
</html>"""


def generate_invoice_pdf_bytes(order_dict: dict, out_dir: Path, lang_mode: str = "bilingual") -> bytes:
    html_str = render_invoice_html(order_dict, lang_mode=lang_mode)
    edge_exe = next((p for p in EDGE_PATHS if p.exists()), None)

    if edge_exe is None:
        raise RuntimeError("Microsoft Edge executable not found for HTML-to-PDF rendering.")

    with tempfile.TemporaryDirectory(dir=str(out_dir)) as tmp:
        tmp_path = Path(tmp)
        html_file = tmp_path / "invoice.html"
        pdf_file = tmp_path / "invoice.pdf"
        profile_dir = tmp_path / "edge_profile"
        html_file.write_text(html_str, encoding="utf-8")

        subprocess.run(
            [
                str(edge_exe),
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--no-first-run",
                "--disable-extensions",
                f"--user-data-dir={profile_dir}",
                f"--print-to-pdf={pdf_file}",
                "--print-to-pdf-no-header",
                html_file.as_uri(),
            ],
            check=True,
            timeout=25,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return pdf_file.read_bytes()
