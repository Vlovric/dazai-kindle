Title: Direct AZW3/MOBI NCX parsing for exact Kindle heading locations (skip Calibre & calibration)  
  
Problem  
Currently, .azw3 and .mobi inputs are converted to .epub via Calibre (ebook-convert), which rewrites the internal XHTML and discards the original byte offsets. As a result,  
LocationResolver must approximate locations from EPUB byte counts and requires manual user calibration.  
  
Solution  
Parse .azw3 and .mobi binary files directly to extract book metadata and Table of Contents entries with exact Kindle locations, bypassing both Calibre conversion and calibration.  
  
Technical Details  
  
• Format detection: When the input book is .azw3 or .mobi, use a direct binary MOBI/KF8 parser instead of BookPreprocessor + EpubLoader + CalibrationFitter. Keep the existing  
EPUB + calibration pipeline unchanged for .epub inputs.  
• PDB / MOBI / KF8 headers:  
• Read PDB record offsets and record 0 MOBI header.  
• For dual-format (joint MOBI7 + KF8) files, check EXTH tag 121 (KF8 boundary record) and read the KF8 MOBI header at that record index instead of record 0.  
• Extract book title and author from the MOBI/EXTH headers (EXTH tag 503 / full title header, tag 100 for author).  
• NCX INDX parsing:  
• Locate the NCX index record via the MOBI header's ncx_idx field (offset 244; 0xFFFFFFFF means no NCX).  
• Parse TAGX, INDX/IDXT entries, and CNCX string records (no decompression of book text records is required).  
• Extract per-entry:  
• Tag 1 (pos): raw byte offset in the uncompressed markup stream  
• Tag 3 (label): heading title via CNCX offset  
• Tag 4 (depth): 0-based nesting depth (level = depth + 1)  
  
• Location formula: Compute exact Kindle location as floor(pos / 150) + 1.  
• Pipeline & validation updates:  
• Make --calibrate optional (ignored/not required) when the input book is .azw3 or .mobi (in CLI ArgsParser, pipeline steps, server execute endpoints, and web UI).  
• Bypass BookPreprocessor (Calibre), LoadEpubStep, ParseTocStep, FitCalibrationStep, and ResolveHeadingsStep (or replace with a unified book/heading loading step that  
populates epubTitle, epubAuthor, tocEntries, and resolvedHeadings directly).  
• --print-calibration-template on .azw3/.mobi can still output headings (or inform the user that calibration is not required).  
  
  
Edge Cases / Constraints  
  
• Only works accurately when the exact same DRM-free .azw3/.mobi file is sideloaded onto the Kindle (does not apply to Send-to-Kindle KFX conversions).  
• If the file is DRM-encrypted (encryption_type != 0), fail with a clear error message.  
• If ncx_idx == 0xFFFFFFFF (no embedded NCX), either fail clearly or fall back to the existing Calibre → EPUB + calibration flow.  
• Handle multi-record INDX (idx_cnt > 1) and multi-record CNCX (offset // 0x10000, offset % 0x10000).  
  
Acceptance Criteria  
  
• Running full run and headings-only mode with .azw3 or .mobi succeeds without --calibrate and without Calibre installed.  
• Heading locations computed from server/src/test/resources/testing/book.azw3 match all ground-truth locations in server/src/test/resources/testing/calibration.txt with 0 error.  
• Existing .epub + --calibrate workflow remains unaffected.  
• Unit and integration tests cover standalone KF8 (.azw3), legacy .mobi, dual MOBI7+KF8, missing NCX, and DRM-encrypted files.