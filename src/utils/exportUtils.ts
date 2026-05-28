import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';

interface Section {
  title: string;
  lines: string[];
}

/**
 * Parses markdown text into discrete sections for structured exports
 */
function parseMarkdownToSections(markdown: string): Section[] {
  const lines = markdown.split('\n');
  const sections: Section[] = [];
  let currentSection: Section = { title: 'General Overview', lines: [] };

  for (let line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) {
      // Save previous section if it has content
      if (currentSection.lines.length > 0 || currentSection.title !== 'General Overview') {
        sections.push(currentSection);
      }
      // Parse new section title (strip out leading '#' and standard markdown emojis)
      const cleanTitle = trimmed
        .replace(/^#+\s*/, '')
        .replace(/[\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD00-\uDFFF]/g, '')
        .trim();
      currentSection = { title: cleanTitle || 'Section', lines: [] };
    } else {
      currentSection.lines.push(line);
    }
  }

  if (currentSection.lines.length > 0 || currentSection.title !== 'General Overview') {
    sections.push(currentSection);
  }

  return sections;
}

/**
 * Clean line items from standard markdown characters
 */
function cleanMarkdownLine(line: string): string {
  return line
    .replace(/^\s*[-*+]\s+/, '') // Bullet points
    .replace(/^\s*\d+\.\s+/, '') // Numbered lists
    .replace(/\*\*|__/g, '') // Bold
    .replace(/\*|_/g, '') // Italic
    .replace(/`([^`]+)`/g, '$1') // Inline code
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Markdown Links
    .trim();
}

/**
 * Export Curriculum Alignment result to a beautiful structured Multi-Sheet Excel Spreadsheet
 */
export function exportAlignmentToExcel(markdownContent: string, topic: string) {
  const sections = parseMarkdownToSections(markdownContent);
  const wb = XLSX.utils.book_new();

  // Create individual sheets based on topics for extreme professional feel
  const overviewData: any[][] = [
    ['BOTBRO AI TRAINING SUITE', ''],
    ['MARKET ALIGNER ROADMAP', ''],
    ['', ''],
    ['Target Technology / Role:', topic],
    ['Export Date:', new Date().toLocaleDateString()],
    ['Powered By:', 'Botbro Intelligence Core (Gemini AI & Analytics)'],
    ['', ''],
    ['DOCUMENT CONTENTS:', '']
  ];

  sections.forEach((sec, idx) => {
    overviewData.push([`${idx + 1}. ${sec.title}`, 'Detailed Analysis']);
  });

  const wsOverview = XLSX.utils.aoa_to_sheet(overviewData);
  
  // Style the overview lightly by setting column widths
  wsOverview['!cols'] = [{ wch: 30 }, { wch: 55 }];
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Summary Log');

  // Let's create tabbed sections
  sections.forEach(sec => {
    const sheetLines: any[][] = [];
    
    // Add stylized Sheet Title or Section banner
    sheetLines.push([sec.title.toUpperCase(), '']);
    sheetLines.push(['==========================================', '']);
    sheetLines.push(['', '']);

    let inTable = false;
    let headers: string[] = [];

    sec.lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) {
        if (!inTable) sheetLines.push([]);
        return;
      }

      // Check if this line is part of a markdown table grid
      if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.includes('-|-')) {
        // Table divider, skip
        inTable = true;
        return;
      }

      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        // Parse markdown table row
        const cells = trimmed
          .split('|')
          .slice(1, -1)
          .map(cell => cleanMarkdownLine(cell));
        
        if (!inTable) {
          headers = cells;
          sheetLines.push(headers);
          inTable = true;
        } else {
          sheetLines.push(cells);
        }
        return;
      }

      // If we exit table context
      if (inTable && (!trimmed.startsWith('|') || !trimmed.endsWith('|'))) {
        inTable = false;
        sheetLines.push([]);
      }

      // Handle standard line elements
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        const clean = cleanMarkdownLine(trimmed);
        sheetLines.push(['•', clean]);
      } else if (/^\d+\./.test(trimmed)) {
        const clean = cleanMarkdownLine(trimmed);
        const num = trimmed.match(/^\d+/)?.toString() || '1';
        sheetLines.push([`${num}.`, clean]);
      } else {
        // Standard paragraphs
        sheetLines.push([cleanMarkdownLine(trimmed)]);
      }
    });

    const ws = XLSX.utils.aoa_to_sheet(sheetLines);
    
    // Set custom column measurements for readabilty
    ws['!cols'] = [{ wch: 15 }, { wch: 75 }, { wch: 25 }, { wch: 25 }];
    
    // Replace disallowed characters in sheet names (/:?*[]\' and max 31 characters)
    let safeName = sec.title.replace(/[\\/*?[\]:]/g, '').substring(0, 31).trim();
    if (!safeName) safeName = `Section ${Math.random().toString(36).substr(2, 4)}`;
    
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  });

  // Write and Save
  const fileName = `Botbro_Alignment_${topic.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

/**
 * Export Curriculum Alignment to a clean, highly styled corporate PDF
 */
export function exportAlignmentToPDF(markdownContent: string, topic: string) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageHeight = doc.internal.pageSize.height;
  const pageWidth = doc.internal.pageSize.width;
  const marginX = 20;
  const startY = 25;
  let cursorY = startY;

  // Header helpers
  const checkNewPage = (neededAmount: number) => {
    if (cursorY + neededAmount >= pageHeight - 20) {
      doc.addPage();
      drawPageBackground();
      cursorY = startY;
    }
  };

  const drawPageBackground = () => {
    // Elegant accent header line
    doc.setFillColor(143, 151, 121); // Olive theme #8F9779
    doc.rect(marginX, 12, pageWidth - (marginX * 2), 1.5, 'F');

    // Page footer
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(`Botbro AI Training Suite - Alignment Report: ${topic}`, marginX, pageHeight - 10);
    const pageNum = (doc as any).internal.getCurrentPageInfo().pageNumber;
    doc.text(`Page ${pageNum}`, pageWidth - marginX - 10, pageHeight - 10);
  };

  // COVER / DOCUMENT HEADER SECTION
  drawPageBackground();
  
  // App Title Logo mark
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(143, 151, 121);
  doc.text('🤖 BOTBRO AI', marginX, 20);

  // Document Title
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(30, 30, 30);
  cursorY = 32;
  doc.text('Curriculum Alignment & Market Roadmap', marginX, cursorY);
  
  cursorY += 8;
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(90, 90, 90);
  doc.text(`Core Target Model: `, marginX, cursorY);
  doc.setFont('Helvetica', 'bold');
  doc.setTextColor(40, 40, 40);
  doc.text(topic, marginX + 38, cursorY);

  cursorY += 6;
  doc.setFont('Helvetica', 'normal');
  doc.setTextColor(90, 90, 90);
  doc.text(`Configured Experience: `, marginX, cursorY);
  doc.setFont('Helvetica', 'bold');
  doc.setTextColor(40, 40, 40);
  doc.text(`Developer Curriculum Benchmarks`, marginX + 44, cursorY);

  cursorY += 6;
  doc.setFont('Helvetica', 'normal');
  doc.setTextColor(120, 120, 120);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, marginX, cursorY);

  cursorY += 10;
  // Draw divider line
  doc.setDrawColor(230, 230, 230);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 10;

  // Process and print Body Markdown Content
  const tempSections = parseMarkdownToSections(markdownContent);

  tempSections.forEach(sec => {
    // Add section header
    checkNewPage(16);
    
    cursorY += 6;
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(14);
    // Dark olive-grey header
    doc.setTextColor(80, 85, 70);
    // Draw simple header background bar
    doc.setFillColor(242, 243, 240);
    doc.rect(marginX, cursorY - 5, pageWidth - (marginX * 2), 8, 'F');
    doc.text(sec.title, marginX + 3, cursorY);
    cursorY += 8;

    sec.lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) {
        cursorY += 3;
        return;
      }

      // Ignore table divider lines
      if (trimmed.startsWith('|') && trimmed.includes('-|-')) {
        return;
      }

      // If markdown table format
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        const cells = trimmed
          .split('|')
          .slice(1, -1)
          .map(cell => cleanMarkdownLine(cell));
        
        checkNewPage(10);
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(60, 60, 60);
        
        let cellWidth = (pageWidth - (marginX * 2)) / Math.max(1, cells.length);
        cells.forEach((cell, idx) => {
          doc.text(cell, marginX + (idx * cellWidth) + 2, cursorY);
        });
        
        cursorY += 6;
        doc.setDrawColor(240, 240, 240);
        doc.line(marginX, cursorY - 4, pageWidth - marginX, cursorY - 4);
        return;
      }

      // Check bullet items or list item
      const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ');
      const isNum = /^\d+\./.test(trimmed);

      const cleanText = cleanMarkdownLine(trimmed);
      doc.setFont('Helvetica', isBullet || isNum ? 'normal' : 'normal');
      doc.setFontSize(10);
      doc.setTextColor(60, 60, 60);

      // Wrap text within boundary width (effective width = 170mm)
      const allowedWidth = pageWidth - (marginX * 2) - (isBullet || isNum ? 8 : 0);
      const outputLines = doc.splitTextToSize(cleanText, allowedWidth);

      outputLines.forEach((pLine: string, idx: number) => {
        checkNewPage(6);
        if (isBullet && idx === 0) {
          doc.setFont('Helvetica', 'bold');
          doc.setTextColor(143, 151, 121);
          doc.text('•', marginX + 2, cursorY);
          doc.setFont('Helvetica', 'normal');
          doc.setTextColor(60, 60, 60);
          doc.text(pLine, marginX + 7, cursorY);
        } else if (isNum && idx === 0) {
          const num = trimmed.match(/^\d+/)?.toString() || '1';
          doc.setFont('Helvetica', 'bold');
          doc.setTextColor(143, 151, 121);
          doc.text(`${num}.`, marginX + 2, cursorY);
          doc.setFont('Helvetica', 'normal');
          doc.setTextColor(60, 60, 60);
          doc.text(pLine, marginX + 8, cursorY);
        } else {
          doc.text(pLine, marginX + (isBullet || isNum ? 7 : 0), cursorY);
        }
        cursorY += 5;
      });
      cursorY += 1.5;
    });

    cursorY += 4;
  });

  // Trigger browser download Dialog
  const fileName = `Botbro_Alignment_${topic.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
  doc.save(fileName);
}
