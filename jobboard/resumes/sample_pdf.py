"""Generate a small, static PDF without user input or storage dependencies."""

SAMPLE_RESUME_NAME = "demo-sample/resume.pdf"


def sample_resume_pdf():
    stream = (
        b"BT /F1 20 Tf 72 735 Td (Alex Morgan - sample resume) Tj "
        b"/F1 12 Tf 0 -32 Td (Fictional candidate for the JobBoard demo.) Tj "
        b"0 -22 Td (Skills: Accessibility, product design, Python.) Tj "
        b"0 -22 Td (Education: BSc Computer Science.) Tj ET"
    )
    objects = (
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream",
    )
    document = bytearray(b"%PDF-1.4\n")
    offsets = []
    for index, obj in enumerate(objects, start=1):
        offsets.append(len(document))
        document.extend(f"{index} 0 obj\n".encode() + obj + b"\nendobj\n")
    xref_offset = len(document)
    size = len(objects) + 1
    document.extend(f"xref\n0 {size}\n0000000000 65535 f \n".encode())
    for offset in offsets:
        document.extend(f"{offset:010d} 00000 n \n".encode())
    document.extend(f"trailer\n<< /Size {size} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode())
    return bytes(document)
