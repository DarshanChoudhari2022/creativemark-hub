import React, { useState } from 'react';
import { PageHeader } from '@/components/shared';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FileText, Download, User, Calendar, Clock, MapPin, CheckCircle, RefreshCw, FileCode } from 'lucide-react';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import { savePDFMobile } from '@/lib/pdf';
import { format } from 'date-fns';
import PizZip from 'pizzip';

export default function InternshipLetter() {
  const [refNo, setRefNo] = useState(`BD/INT/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`);
  const [date, setDate] = useState(format(new Date(), 'dd/MM/yyyy'));
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(format(new Date(), 'dd/MM/yyyy'));
  const [duration, setDuration] = useState('90');
  const [offlineDays, setOfflineDays] = useState('3');

  const handleGenerateDefaultRef = () => {
    setRefNo(`BD/INT/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`);
  };

  const handleDownloadDOCX = async () => {
    if (!name.trim()) {
      toast.error('Please enter the Intern name');
      return;
    }

    try {
      const response = await fetch('/assets/Internship_Offer_Letter.docx');
      if (!response.ok) throw new Error('Could not fetch official template docx file');
      const arrayBuffer = await response.arrayBuffer();

      const zip = new PizZip(arrayBuffer);
      let docXml = zip.file("word/document.xml")?.asText() || "";

      // Replace placeholders in official document XML
      docXml = docXml
        .replace(/Ref No:\s*130701/g, `Ref No: ${refNo}`)
        .replace(/14\/07\/2026/g, date)
        .replace(/Atharva Badade/g, name)
        .replace(/14\/07\/26/g, startDate)
        .replace(/90 days/g, `${duration} days`);

      zip.file("word/document.xml", docXml);

      const out = zip.generate({
        type: "blob",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      const fileName = `Internship_Offer_Letter_${name.replace(/\s+/g, '_')}.docx`;

      const link = document.createElement('a');
      link.href = URL.createObjectURL(out);
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success('Official DOCX document downloaded!');
    } catch (error: any) {
      console.error('Error generating DOCX:', error);
      toast.error(`Error generating DOCX: ${error.message || error}`);
    }
  };

  const handleDownloadPDF = async () => {
    if (!name.trim()) {
      toast.error('Please enter the Intern name');
      return;
    }

    try {
      const doc = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4',
      });

      const pageW = doc.internal.pageSize.width;
      const pageH = doc.internal.pageSize.height;
      const margin = 20;
      const contentW = pageW - margin * 2;
      let y = 15;

      // Helper to add letterhead
      const addHeader = (pdf: jsPDF) => {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(16);
        pdf.setTextColor(37, 99, 235); // Brand Blue
        pdf.text('BRACKETDEX TECHNOLOGIES', margin, y);

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(120, 120, 120);
        pdf.text('Software Development | Technology & Product Engineering | Digital Solutions', margin, y + 4.5);

        // Header line
        pdf.setDrawColor(220, 220, 220);
        pdf.setLineWidth(0.3);
        pdf.line(margin, y + 6.5, pageW - margin, y + 6.5);
        y += 15;
      };

      // Helper to add footer
      const addFooter = (pdf: jsPDF, pageNum: number, totalPages: number) => {
        pdf.setDrawColor(220, 220, 220);
        pdf.setLineWidth(0.3);
        pdf.line(margin, pageH - 20, pageW - margin, pageH - 20);

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.setTextColor(120, 120, 120);
        pdf.text('BracketDex Technologies | Pune, Maharashtra, India | www.BracketDex.com', margin, pageH - 15);
        pdf.text(`Page ${pageNum} of ${totalPages}`, pageW - margin - 15, pageH - 15);
      };

      // First page header
      addHeader(doc);

      // Ref No and Date
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(26, 26, 26);
      doc.text(`Ref No: ${refNo}`, margin, y);
      doc.text(`Date: ${date}`, pageW - margin - 40, y);
      y += 15;

      // Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      doc.text('INTERNSHIP OFFER LETTER', pageW / 2, y, { align: 'center' });
      doc.line(pageW / 2 - 28, y + 1, pageW / 2 + 28, y + 1);
      y += 12;

      // Dear Intern
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(`Dear ${name},`, margin, y);
      y += 8;

      // Welcome body
      const welcomeText = `We are happy to welcome you as part of Team BracketDex as an Intern effective from ${startDate}.`;
      const welcomeLines = doc.splitTextToSize(welcomeText, contentW);
      doc.text(welcomeLines, margin, y);
      y += (welcomeLines.length * 5.5) + 6;

      // Nature of Internship
      doc.setFont('helvetica', 'bold');
      doc.text('Nature of Internship:', margin, y);
      y += 6;

      doc.setFont('helvetica', 'normal');
      const natureText = `The internship offered is for a minimum period of ${duration} days, During your internship, you are expected to achieve certain outcomes/deliverables that will ensure the successful completion of your internship as per the internship plan filled in daily via DexHub and submitted by you.`;
      const natureLines = doc.splitTextToSize(natureText, contentW);
      doc.text(natureLines, margin, y);
      y += (natureLines.length * 5.5) + 8;

      // Internship Terms
      doc.setFont('helvetica', 'bold');
      doc.text('Internship Terms:', margin, y);
      y += 6;

      doc.text('Payouts & Incentives:', margin, y);
      y += 6;

      doc.setFont('helvetica', 'normal');
      const termsBullet1 = `• This internship is purely on a pay-per-project basis; this does not involve any fixed payout unless declared upfront for any project or Client.`;
      const termsBullet2 = `• For handling the delivery of any Clients, we will declare a fixed payout, if any, for the particular assignment.`;
      const termsBullet3 = `• On deputation assignments to our clients, we will declare upfront additional payouts for the particular assignment, if any.`;

      const drawBullet = (text: string) => {
        const lines = doc.splitTextToSize(text, contentW - 5);
        doc.text(lines, margin + 3, y);
        y += (lines.length * 5.5) + 1.5;
      };

      drawBullet(termsBullet1);
      drawBullet(termsBullet2);
      drawBullet(termsBullet3);
      y += 4;

      doc.setFont('helvetica', 'bold');
      doc.text('Please Note:', margin, y);
      y += 6;

      doc.setFont('helvetica', 'normal');
      drawBullet(`• It is important to note that this engagement letter signifies the commencement of our potential collaboration opportunities. However, it does not establish any obligation or assurance of project allocation at this stage.`);
      drawBullet(`• For any item not covered in this, the payout will be agreed upon and documented upfront.`);
      drawBullet(`• All the payouts shall be released to you upon invoice realization from the Clients.`);
      drawBullet(`• All payouts will be calculated after deducting the statutory tax component.`);

      // Add footer for page 1
      addFooter(doc, 1, 2);

      // --- PAGE 2 ---
      doc.addPage();
      y = 15;
      addHeader(doc);

      doc.setFont('helvetica', 'bold');
      doc.text('Future Consideration:', margin, y);
      y += 6;

      doc.setFont('helvetica', 'normal');
      const futureText = `With continued mutually beneficial association, we will be happy to re-look at these internship terms with mutual agreement in writing.`;
      const futureLines = doc.splitTextToSize(futureText, contentW);
      doc.text(futureLines, margin, y);
      y += (futureLines.length * 5.5) + 8;

      // Confidentiality
      doc.setFont('helvetica', 'bold');
      doc.text('Confidentiality:', margin, y);
      y += 6;

      doc.setFont('helvetica', 'normal');
      const confText1 = `Confidential and Proprietary Information. In the course of performing the Services, the Intern will be exposed to confidential and proprietary information of BracketDex Technologies. "Confidential Information" shall mean any data or information that is competitively sensitive material and not generally known to the public, including but not limited to information relating to development plans, marketing strategies, finance, operations, systems, proprietary concepts, documentation, reports, data, specifications, source code, object code, know-how, trade secrets, customer lists, customer relationships, supplier lists, pricing, business plans and internal performance results, technical information, designs, processes, or procedures which BracketDex Technologies considers confidential and proprietary.`;
      const confLines1 = doc.splitTextToSize(confText1, contentW);
      doc.text(confLines1, margin, y);
      y += (confLines1.length * 5.5) + 4;

      const confText2 = `Confidentiality Obligations. Except as otherwise expressly permitted in this Agreement, the Intern shall not disclose or use in any manner, directly or indirectly, any Confidential Information either during the term of this Agreement or at any time thereafter, except as required to perform the Services or with BracketDex Technologies' prior written consent.`;
      const confLines2 = doc.splitTextToSize(confText2, contentW);
      doc.text(confLines2, margin, y);
      y += (confLines2.length * 5.5) + 4;

      const confText3 = `Rights in Confidential Information. All Confidential Information disclosed to the Intern by BracketDex Technologies (i) is and shall remain the sole and exclusive property of BracketDex Technologies, and (ii) is disclosed or permitted to be acquired by the Intern solely in reliance on the Intern's agreement to maintain the Confidential Information in confidence and not to use or disclose it to any other person.`;
      const confLines3 = doc.splitTextToSize(confText3, contentW);
      doc.text(confLines3, margin, y);
      y += (confLines3.length * 5.5) + 4;

      const confText4 = `Irreparable Harm. The Intern acknowledges that use or disclosure of any Confidential Information in a manner inconsistent with this Agreement will give rise to irreparable injury for which damages would not be an adequate remedy. Accordingly, BracketDex Technologies shall be entitled to equitable or injunctive relief, in addition to any other legally permissible remedy, including attorney's fees and costs.`;
      const confLines4 = doc.splitTextToSize(confText4, contentW);
      doc.text(confLines4, margin, y);
      y += (confLines4.length * 5.5) + 8;

      // Restrictive Covenant
      doc.setFont('helvetica', 'bold');
      doc.text('Restrictive Covenant:', margin, y);
      y += 6;

      doc.setFont('helvetica', 'normal');
      const restText1 = `BracketDex Technologies and its affiliated entities are engaged in the business of Technology, Software Development & Digital Product Engineering Services. The covenants contained in this paragraph (the "Restrictive Covenants") are given and made by the Intern to induce the Company to engage the Intern under the terms of the internship Agreement, and the Intern acknowledges sufficiency of consideration for these Restrictive Covenants.`;
      const restLines1 = doc.splitTextToSize(restText1, contentW);
      doc.text(restLines1, margin, y);
      y += (restLines1.length * 5.5) + 4;

      const restText2 = `The Intern expressly covenants and agrees that, during the internship and for a period of twelve (12) months following its termination (the "Restrictive Period"), he/she will abide by the following restrictive covenants unless an exception is specifically provided in writing signed by the Company.\n\na. Non-Solicitation:\nDuring the Restrictive Period, the Intern agrees not to, directly or indirectly, solicit or induce any Customer, Prospective Customer, supplier, vendor, employee, or agent of the Company to discontinue, reduce, or detrimentally modify their relationship with the Company, or to be employed by or perform services for a competing business, as detailed in the full internship agreement.`;
      const restLines2 = doc.splitTextToSize(restText2, contentW);
      doc.text(restLines2, margin, y);
      y += (restLines2.length * 5.5) + 8;

      // Governing Law
      doc.setFont('helvetica', 'bold');
      doc.text('Governing Law:', margin, y);
      y += 6;

      doc.setFont('helvetica', 'normal');
      const govText = `The terms of this Agreement and the rights of the Parties hereto shall be governed exclusively by the laws of the State of Maharashtra, without regard to its conflict of law provisions.`;
      const govLines = doc.splitTextToSize(govText, contentW);
      doc.text(govLines, margin, y);
      y += (govLines.length * 5.5) + 8;

      // Closing remarks
      const closingText = `Wish you a happy learning, networking, and growth @BracketDex.\n\nLook forward to having a great learning tenure with you while all of us @BracketDex support you to excel in your assignments.`;
      const closingLines = doc.splitTextToSize(closingText, contentW);
      doc.text(closingLines, margin, y);
      y += (closingLines.length * 5.5) + 10;

      // Regards & Signatures
      doc.text('Regards,', margin, y);
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.text('Darshan Choudhari', margin, y);
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.text('BracketDex Technologies', margin, y);
      y += 14;

      // Acceptance Header
      doc.setFont('helvetica', 'bold');
      doc.text('ACCEPTANCE', pageW / 2, y, { align: 'center' });
      y += 6;

      doc.setFont('helvetica', 'normal');
      const accText = `I am pleased to accept and agree with the engagement terms after reviewing and understanding the content of this Internship Letter.`;
      const accLines = doc.splitTextToSize(accText, contentW);
      doc.text(accLines, margin, y);
      y += (accLines.length * 5.5) + 10;

      // Accept Signatures lines
      doc.line(margin, y, margin + 60, y);
      doc.line(pageW - margin - 60, y, pageW - margin, y);
      
      doc.setFontSize(8.5);
      doc.text('Accepted By (Signature)', margin, y + 4.5);
      doc.text(`Name of Signatory: ${name}`, margin, y + 9);
      
      doc.text('Authorized Signatory', pageW - margin - 60, y + 4.5);
      doc.text('Position of Signatory: Intern', margin, y + 13.5);

      addFooter(doc, 2, 2);

      // Save PDF
      const formattedFilename = `Internship_Offer_Letter_${name.replace(/\s+/g, '_')}.pdf`;
      await savePDFMobile(doc, formattedFilename);
      toast.success('Internship letter PDF generated successfully!');
    } catch (error: any) {
      console.error(error);
      toast.error(`Error generating PDF: ${error.message || error}`);
    }
  };

  return (
    <div className="container mx-auto p-4 max-w-7xl">
      <PageHeader 
        title="Internship Letter Generator" 
        subtitle="Generate and download official internship offer letters directly from official document templates."
      />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 mt-6">
        {/* Input Form Column */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border border-border/80 shadow-md">
            <CardContent className="p-6 space-y-5">
              <div className="flex items-center gap-2 pb-3 border-b border-border">
                <FileText className="h-5 w-5 text-primary" />
                <h3 className="font-semibold text-lg">Letter Details</h3>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label htmlFor="refNo" className="text-sm font-medium">Reference Number</Label>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-6 w-6 text-muted-foreground hover:text-primary" 
                      onClick={handleGenerateDefaultRef}
                      title="Regenerate Reference ID"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <Input 
                    id="refNo" 
                    placeholder="BD/INT/2026/001" 
                    value={refNo} 
                    onChange={(e) => setRefNo(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="date" className="text-sm font-medium">Letter Date</Label>
                  <Input 
                    id="date" 
                    value={date} 
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="name" className="text-sm font-medium">Intern Name <span className="text-destructive">*</span></Label>
                  <div className="relative">
                    <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input 
                      id="name" 
                      className="pl-9"
                      placeholder="e.g. Atharva Badade" 
                      value={name} 
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="startDate" className="text-sm font-medium">Effective Start Date</Label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input 
                      id="startDate" 
                      className="pl-9"
                      placeholder="e.g. 14/07/2026" 
                      value={startDate} 
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="duration" className="text-sm font-medium">Duration (Days)</Label>
                    <div className="relative">
                      <Clock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input 
                        id="duration" 
                        type="number"
                        className="pl-9"
                        placeholder="90" 
                        value={duration} 
                        onChange={(e) => setDuration(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="offlineDays" className="text-sm font-medium">Offline Days/Wk</Label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input 
                        id="offlineDays" 
                        type="number"
                        className="pl-9"
                        placeholder="3" 
                        value={offlineDays} 
                        onChange={(e) => setOfflineDays(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-border space-y-2">
                <Button className="w-full gap-2 shadow-sm font-medium" size="lg" onClick={handleDownloadPDF}>
                  <Download className="h-4.5 w-4.5" />
                  Download Official PDF
                </Button>
                <Button variant="outline" className="w-full gap-2 font-medium" onClick={handleDownloadDOCX}>
                  <FileCode className="h-4 w-4 text-blue-600" />
                  Download Official DOCX
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Live Preview Column */}
        <div className="lg:col-span-3">
          <Card className="border border-border/80 shadow-md bg-stone-50 overflow-hidden">
            <div className="px-6 py-4 bg-white border-b border-border flex justify-between items-center">
              <span className="font-semibold text-sm text-muted-foreground uppercase tracking-wider">Official Document Preview</span>
              <span className="text-xs bg-green-50 text-green-700 px-2.5 py-1 rounded-full border border-green-200 flex items-center gap-1.5 font-medium">
                <CheckCircle className="h-3 w-3" /> Template Loaded
              </span>
            </div>
            
            <CardContent className="p-8 md:p-12 overflow-y-auto max-h-[720px]">
              {/* Letter Sheet */}
              <div className="bg-white p-8 md:p-10 border border-stone-200 shadow-sm rounded mx-auto max-w-2xl text-stone-800 font-serif leading-relaxed text-[13px] md:text-sm space-y-6">
                
                {/* Header */}
                <div className="border-b border-stone-200 pb-3 font-sans">
                  <div className="text-blue-600 font-extrabold text-lg tracking-tight uppercase">BRACKETDEX TECHNOLOGIES</div>
                  <div className="text-stone-500 text-[10px] uppercase tracking-wider">Software Development | Technology & Product Engineering | Digital Solutions</div>
                </div>

                {/* Ref & Date */}
                <div className="flex justify-between font-sans text-xs text-stone-600">
                  <div>Ref No: <span className="font-semibold">{refNo || '____________'}</span></div>
                  <div>Date: <span className="font-semibold">{date || '____________'}</span></div>
                </div>

                {/* Title */}
                <div className="text-center font-bold text-base underline py-2 font-sans tracking-wide">
                  INTERNSHIP OFFER LETTER
                </div>

                {/* Dear Intern */}
                <div>
                  Dear <span className="font-semibold underline text-blue-600 font-sans">{name || '[Intern Name]'}</span>,
                </div>

                {/* Welcome */}
                <p>
                  We are happy to welcome you as part of Team BracketDex as an Intern effective from <span className="font-semibold text-blue-600 font-sans">{startDate || '__________'}</span>.
                </p>

                {/* Nature */}
                <div className="space-y-2">
                  <div className="font-bold font-sans">Nature of Internship:</div>
                  <p>
                    The internship offered is for a minimum period of <span className="font-semibold text-blue-600 font-sans">{duration || '90'}</span> days, During your internship, you are expected to achieve certain outcomes/deliverables that will ensure the successful completion of your internship as per the internship plan filled in daily via DexHub and submitted by you..
                  </p>
                </div>

                {/* Terms */}
                <div className="space-y-2">
                  <div className="font-bold font-sans">Internship Terms:</div>
                  <div className="font-bold font-sans text-xs underline">Payouts & Incentives:</div>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>This internship is purely on a pay-per-project basis; this does not involve any fixed payout unless declared upfront for any project or Client.</li>
                    <li>For handling the delivery of any Clients, we will declare a fixed payout, if any, for the particular assignment.</li>
                    <li>On deputation assignments to our clients, we will declare upfront additional payouts for the particular assignment, if any.</li>
                  </ul>
                  
                  <div className="font-bold font-sans text-xs underline pt-2">Please Note:</div>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>It is important to note that this engagement letter signifies the commencement of our potential collaboration opportunities. However, it does not establish any obligation or assurance of project allocation at this stage.</li>
                    <li>For any item not covered in this, the payout will be agreed upon and documented upfront.</li>
                    <li>All the payouts shall be released to you upon invoice realization from the Clients.</li>
                    <li>All payouts will be calculated after deducting the statutory tax component.</li>
                  </ul>
                </div>

                {/* Break Indicator */}
                <div className="border-t border-dashed border-stone-300 my-8 pt-2 text-center font-sans text-[10px] text-stone-400 select-none">
                  [ Page Break ]
                </div>

                {/* Future */}
                <div className="space-y-2">
                  <div className="font-bold font-sans">Future Consideration:</div>
                  <p>
                    With continued mutually beneficial association, we will be happy to re-look at these internship terms with mutual agreement in writing.
                  </p>
                </div>

                {/* Confidentiality */}
                <div className="space-y-2">
                  <div className="font-bold font-sans">Confidentiality:</div>
                  <p className="text-[11px] md:text-xs text-stone-600">
                    Confidential and Proprietary Information. In the course of performing the Services, the Intern will be exposed to confidential and proprietary information of BracketDex Technologies. "Confidential Information" shall mean any data or information that is competitively sensitive material and not generally known to the public...
                  </p>
                </div>

                {/* Restrictive */}
                <div className="space-y-2">
                  <div className="font-bold font-sans">Restrictive Covenant:</div>
                  <p className="text-[11px] md:text-xs text-stone-600">
                    BracketDex Technologies and its affiliated entities are engaged in the business of Technology, Software Development & Digital Product Engineering Services...
                  </p>
                </div>

                {/* Regards */}
                <div className="pt-6 font-sans">
                  <p className="mb-4">Regards,</p>
                  <p className="font-bold text-stone-800">Darshan Choudhari</p>
                  <p className="text-xs text-stone-500">BracketDex Technologies</p>
                </div>

                {/* Acceptance */}
                <div className="pt-6 border-t border-stone-200 space-y-4">
                  <div className="font-bold text-center font-sans">ACCEPTANCE</div>
                  <p className="text-xs text-stone-600 italic">
                    I am pleased to accept and agree with the engagement terms after reviewing and understanding the content of this Internship Letter.
                  </p>
                  <div className="flex justify-between pt-6 text-xs text-stone-600">
                    <div className="space-y-1">
                      <div className="border-t border-stone-400 w-44 pt-1">Accepted By (Signature)</div>
                      <div>Name of Signatory: <span className="font-semibold text-stone-800">{name || '______________________'}</span></div>
                      <div>Position of Signatory: Intern</div>
                    </div>
                    <div className="space-y-1 text-right">
                      <div className="border-t border-stone-400 w-44 pt-1 ml-auto">Authorized Signatory</div>
                      <div className="text-stone-500">BracketDex Technologies</div>
                    </div>
                  </div>
                </div>

              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
