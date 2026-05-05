param(
  [string]$InputPath = (Join-Path $PSScriptRoot "..\NutriTrack_Synopsis_Draft.md"),
  [string]$OutputPath = (Join-Path $PSScriptRoot "..\NutriTrack_Synopsis.docx")
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Escape-Xml {
  param([string]$Text)
  if ($null -eq $Text) { return "" }
  return [System.Security.SecurityElement]::Escape($Text)
}

function Pt-ToTwips {
  param([int]$Pt)
  return [int]([math]::Round($Pt * 20))
}

function Clean-Text {
  param([string]$Text)
  if ($null -eq $Text) { return "" }
  $value = $Text.Trim()
  $value = $value -replace '\*\*', ''
  $value = $value -replace '`', ''
  $value = $value -replace '\s+', ' '
  return $value.Trim()
}

function New-Run {
  param(
    [string]$Text,
    [int]$Pt = 16,
    [switch]$Bold,
    [switch]$Italic,
    [string]$Color
  )

  $rPr = @(
    '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>',
    "<w:sz w:val=""$(($Pt * 2))""/>",
    "<w:szCs w:val=""$(($Pt * 2))""/>"
  )

  if ($Bold) { $rPr += '<w:b/>' }
  if ($Italic) { $rPr += '<w:i/>' }
  if ($Color) { $rPr += "<w:color w:val=""$Color""/>" }

  $escaped = Escape-Xml $Text
  return "<w:r><w:rPr>$($rPr -join '')</w:rPr><w:t xml:space=""preserve"">$escaped</w:t></w:r>"
}

function New-Paragraph {
  param(
    [string[]]$Runs,
    [ValidateSet("left", "center", "right", "both")]
    [string]$Align = "left",
    [int]$BeforePt = 0,
    [int]$AfterPt = 0,
    [int]$LeftPt = 0,
    [int]$RightPt = 0,
    [int]$HangingPt = 0
  )

  $pPr = @('<w:pStyle w:val="Normal"/>')
  if ($Align -ne "left") { $pPr += "<w:jc w:val=""$Align""/>" }
  if ($BeforePt -or $AfterPt) {
    $pPr += "<w:spacing w:before=""$(Pt-ToTwips $BeforePt)"" w:after=""$(Pt-ToTwips $AfterPt)""/>"
  }
  if ($LeftPt -or $RightPt -or $HangingPt) {
    $ind = @()
    if ($LeftPt) { $ind += "w:left=""$(Pt-ToTwips $LeftPt)""" }
    if ($RightPt) { $ind += "w:right=""$(Pt-ToTwips $RightPt)""" }
    if ($HangingPt) { $ind += "w:hanging=""$(Pt-ToTwips $HangingPt)""" }
    $pPr += "<w:ind $($ind -join ' ') />"
  }

  $runXml = $Runs
  if (-not $runXml -or $runXml.Count -eq 0) {
    $runXml = @(New-Run -Text ' ' -Pt 16)
  }

  return "<w:p><w:pPr>$($pPr -join '')</w:pPr>$($runXml -join '')</w:p>"
}

function New-PageBreak {
  return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
}

function New-TableCell {
  param(
    [string]$Text,
    [int]$WidthTwips,
    [switch]$Header
  )

  $fill = if ($Header) { 'EDE9FE' } else { 'FFFFFF' }
  $size = if ($Header) { 12 } else { 11 }
  $runs = @(New-Run (Clean-Text $Text) -Pt $size -Bold:$Header)
  $p = New-Paragraph -Runs $runs -Align "left"

  return @"
<w:tc>
  <w:tcPr>
    <w:tcW w:w="$WidthTwips" w:type="dxa"/>
    <w:shd w:fill="$fill"/>
    <w:vAlign w:val="center"/>
  </w:tcPr>
  $p
</w:tc>
"@
}

function New-TableRow {
  param(
    [string[]]$Cells,
    [int[]]$WidthsTwips,
    [switch]$Header
  )

  $tc = for ($i = 0; $i -lt $Cells.Count; $i++) {
    New-TableCell -Text $Cells[$i] -WidthTwips $WidthsTwips[$i] -Header:$Header
  }

  return "<w:tr>$($tc -join '')</w:tr>"
}

function New-Table {
  param(
    [object[]]$Rows,
    [int[]]$WidthsTwips
  )

  $gridCols = ($WidthsTwips | ForEach-Object { "<w:gridCol w:w=""$_""/>" }) -join ''
  $tblRows = @()
  for ($i = 0; $i -lt $Rows.Count; $i++) {
    $tblRows += New-TableRow -Cells $Rows[$i] -WidthsTwips $WidthsTwips -Header:($i -eq 0)
  }

  return @"
<w:tbl>
  <w:tblPr>
    <w:tblW w:w="0" w:type="auto"/>
    <w:tblLook w:firstRow="1" w:firstColumn="0" w:lastRow="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/>
    <w:tblBorders>
      <w:top w:val="single" w:sz="8" w:space="0" w:color="B8B8B8"/>
      <w:left w:val="single" w:sz="8" w:space="0" w:color="B8B8B8"/>
      <w:bottom w:val="single" w:sz="8" w:space="0" w:color="B8B8B8"/>
      <w:right w:val="single" w:sz="8" w:space="0" w:color="B8B8B8"/>
      <w:insideH w:val="single" w:sz="8" w:space="0" w:color="B8B8B8"/>
      <w:insideV w:val="single" w:sz="8" w:space="0" w:color="B8B8B8"/>
    </w:tblBorders>
  </w:tblPr>
  <w:tblGrid>$gridCols</w:tblGrid>
  $($tblRows -join "`n")
</w:tbl>
"@
}

function Parse-MarkdownTable {
  param([string[]]$Lines)
  $rows = @()
  foreach ($line in $Lines) {
    $trimmed = $line.Trim()
    if (-not $trimmed) { continue }
    if ($trimmed -match '^\|?[-:\s|]+\|?$') { continue }
    $cells = $trimmed.Trim('|').Split('|') | ForEach-Object { Clean-Text $_ }
    if ($cells.Count -gt 0) {
      $rows += ,$cells
    }
  }
  return $rows
}

function Add-BodyLine {
  param(
    [string]$Line,
    [System.Collections.Generic.List[string]]$Xml
  )

  $text = Clean-Text $Line
  if (-not $text) { return }

  if ($text -match '^\d+\.\s+') {
    $Xml.Add((New-Paragraph -Runs @(New-Run $text -Pt 16) -Align "both" -BeforePt 0 -AfterPt 2))
    return
  }

  if ($text.StartsWith('- ')) {
    $bulletText = $text.Substring(2).Trim()
    $Xml.Add((New-Paragraph -Runs @(
      (New-Run -Text '• ' -Pt 16 -Bold),
      (New-Run -Text $bulletText -Pt 16)
    ) -Align "left" -BeforePt 0 -AfterPt 2 -LeftPt 18 -HangingPt 6))
    return
  }

  $Xml.Add((New-Paragraph -Runs @(New-Run $text -Pt 16) -Align "both" -BeforePt 0 -AfterPt 4))
}

$markdown = Get-Content -LiteralPath $InputPath -Raw
$lines = $markdown -split "`r?`n"

$xmlParts = New-Object System.Collections.Generic.List[string]

function Add-TitlePage {
  param([System.Collections.Generic.List[string]]$Xml)

  $Xml.Add((New-Paragraph -Runs @(New-Run 'Synopsis on' -Pt 22 -Bold) -Align "center" -BeforePt 10 -AfterPt 4))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'NutriTrack: AI-Powered Nutrition and Fitness Tracking System' -Pt 24 -Bold) -Align "center" -BeforePt 0 -AfterPt 14))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'in partial fulfillment of the requirement for the degree of' -Pt 14) -Align "center" -AfterPt 0))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'Bachelor of Technology' -Pt 18 -Bold) -Align "center" -AfterPt 0))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'in' -Pt 14) -Align "center" -AfterPt 0))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'Computer Science and Engineering' -Pt 18 -Bold) -Align "center" -AfterPt 10))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'Submitted by' -Pt 16 -Bold) -Align "center" -AfterPt 4))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'Kanishk Pratap Singh (2201331690030)' -Pt 16) -Align "center" -AfterPt 2))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'Navyug Baliyan (2201331690036)' -Pt 16) -Align "center" -AfterPt 2))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'Sanyam Choudhary (2201331690048)' -Pt 16) -Align "center" -AfterPt 10))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'Under the supervision of' -Pt 16 -Bold) -Align "center" -AfterPt 4))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'Swati Vishnoi' -Pt 16 -Bold) -Align "center" -AfterPt 2))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'Designation, Department of CSE' -Pt 14) -Align "center" -AfterPt 12))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'NOIDA INSTITUTE OF ENGINEERING AND TECHNOLOGY' -Pt 18 -Bold) -Align "center" -AfterPt 2))
  $Xml.Add((New-Paragraph -Runs @(New-Run 'GREATER NOIDA' -Pt 16 -Bold) -Align "center" -AfterPt 0))
}

function Add-TocTable {
  param([System.Collections.Generic.List[string]]$Xml)

  $Xml.Add((New-Paragraph -Runs @(New-Run 'Table of Contents' -Pt 18 -Bold) -Align "center" -BeforePt 6 -AfterPt 8))
  $rows = @(
    @('Sr. No.', 'Topic', 'Suggested Page No.'),
    @('1', 'Title Page', 'i'),
    @('2', 'Table of Contents', 'ii'),
    @('3', 'Introduction', '1-3'),
    @('4', 'Existing Systems', '4-6'),
    @('5', 'Problem Statement', '7'),
    @('6', 'Proposed Methodology', '8-15'),
    @('7', 'Feasibility Study', '16-17'),
    @('8', 'Facilities Required for Proposed Work', '18'),
    @('9', 'Conclusion', '19'),
    @('10', 'References', '20')
  )
  $Xml.Add((New-Table -Rows $rows -WidthsTwips @(1100, 6600, 1660)))
}

Add-TitlePage -Xml $xmlParts
$xmlParts.Add((New-PageBreak))
Add-TocTable -Xml $xmlParts
$xmlParts.Add((New-PageBreak))

$inBody = $false
$stop = $false

for ($i = 0; $i -lt $lines.Count; $i++) {
  $line = $lines[$i]
  $trim = $line.Trim()

  if ($trim -eq '## Introduction') {
    $inBody = $true
  }

  if ($trim -eq '## Optional Extra Pages') {
    break
  }

  if (-not $inBody) {
    continue
  }

  if ($trim -eq '---') {
    continue
  }

  if ($trim -match '^##\s+(.*)') {
    $heading = Clean-Text $Matches[1]
    $xmlParts.Add((New-Paragraph -Runs @(New-Run $heading -Pt 18 -Bold) -Align "center" -BeforePt 8 -AfterPt 6))
    continue
  }

  if ($trim -match '^###\s+(.*)') {
    $subHeading = Clean-Text $Matches[1]
    $xmlParts.Add((New-Paragraph -Runs @(New-Run $subHeading -Pt 16 -Bold) -Align "left" -BeforePt 6 -AfterPt 4))
    continue
  }

  if ($trim.StartsWith('|')) {
    $tableLines = New-Object System.Collections.Generic.List[string]
    while ($i -lt $lines.Count -and $lines[$i].Trim().StartsWith('|')) {
      $tableLines.Add($lines[$i])
      $i++
    }
    $i--
    $rows = Parse-MarkdownTable -Lines $tableLines.ToArray()
    if ($rows.Count -gt 0) {
      $colCount = $rows[0].Count
      $usableWidth = 9360
      $baseWidth = [int][math]::Floor($usableWidth / $colCount)
      $widths = for ($c = 0; $c -lt $colCount; $c++) {
        if ($c -eq $colCount - 1) {
          $usableWidth - ($baseWidth * ($colCount - 1))
        } else {
          $baseWidth
        }
      }
      $xmlParts.Add((New-Table -Rows $rows -WidthsTwips $widths))
      $xmlParts.Add((New-Paragraph -Runs @(New-Run -Text ' ' -Pt 16) -AfterPt 4))
    }
    continue
  }

  if (-not $trim) {
    $xmlParts.Add((New-Paragraph -Runs @(New-Run -Text ' ' -Pt 16) -AfterPt 4))
    continue
  }

  Add-BodyLine -Line $line -Xml $xmlParts
}

$sectPr = @"
<w:sectPr>
  <w:pgSz w:w="12240" w:h="15840"/>
  <w:pgMar w:top="1440" w:right="1080" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
  <w:cols w:space="720"/>
</w:sectPr>
"@

$documentXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    $($xmlParts -join "`n")
    $sectPr
  </w:body>
</w:document>
"@

$stylesXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="32"/>
        <w:szCs w:val="32"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="32"/>
      <w:szCs w:val="32"/>
    </w:rPr>
    <w:pPr>
      <w:spacing w:after="0" w:line="240" w:lineRule="auto"/>
    </w:pPr>
  </w:style>
</w:styles>
"@

$settingsXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:compat>
    <w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="14"/>
  </w:compat>
</w:settings>
"@

$coreXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>NutriTrack Synopsis</dc:title>
  <dc:subject>AI-Powered Nutrition and Fitness Tracking System</dc:subject>
  <dc:creator>Codex</dc:creator>
  <cp:keywords>NutriTrack, Synopsis, AI, Nutrition, Fitness</cp:keywords>
  <dc:description>Project synopsis for NutriTrack</dc:description>
  <cp:lastModifiedBy>Codex</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">2026-04-08T00:00:00Z</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">2026-04-08T00:00:00Z</dcterms:modified>
</cp:coreProperties>
"@

$appXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Microsoft Office Word</Application>
  <DocSecurity>0</DocSecurity>
  <ScaleCrop>false</ScaleCrop>
  <HeadingPairs>
    <vt:vector size="2" baseType="variant">
      <vt:variant>
        <vt:lpstr>Title</vt:lpstr>
      </vt:variant>
      <vt:variant>
        <vt:i4>1</vt:i4>
      </vt:variant>
    </vt:vector>
  </HeadingPairs>
  <TitlesOfParts>
    <vt:vector size="1" baseType="lpstr">
      <vt:lpstr>NutriTrack Synopsis</vt:lpstr>
    </vt:vector>
  </TitlesOfParts>
  <Company>NIET</Company>
  <LinksUpToDate>false</LinksUpToDate>
  <SharedDoc>false</SharedDoc>
  <HyperlinksChanged>false</HyperlinksChanged>
  <AppVersion>16.0000</AppVersion>
</Properties>
"@

$docRels = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
</Relationships>
"@

$contentTypes = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>
"@

$rels = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>
"@

if (Test-Path $OutputPath) {
  Remove-Item -LiteralPath $OutputPath -Force
}

$fileStream = [System.IO.File]::Open($OutputPath, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
$archive = New-Object System.IO.Compression.ZipArchive($fileStream, [System.IO.Compression.ZipArchiveMode]::Create, $false)

function Add-ZipEntry {
  param(
    [System.IO.Compression.ZipArchive]$Archive,
    [string]$Name,
    [string]$Content
  )

  $entry = $Archive.CreateEntry($Name)
  $stream = $entry.Open()
  $writer = New-Object System.IO.StreamWriter($stream, [System.Text.Encoding]::UTF8)
  $writer.Write($Content)
  $writer.Flush()
  $writer.Dispose()
  $stream.Dispose()
}

Add-ZipEntry -Archive $archive -Name '[Content_Types].xml' -Content $contentTypes
Add-ZipEntry -Archive $archive -Name '_rels/.rels' -Content $rels
Add-ZipEntry -Archive $archive -Name 'word/document.xml' -Content $documentXml
Add-ZipEntry -Archive $archive -Name 'word/styles.xml' -Content $stylesXml
Add-ZipEntry -Archive $archive -Name 'word/settings.xml' -Content $settingsXml
Add-ZipEntry -Archive $archive -Name 'word/_rels/document.xml.rels' -Content $docRels
Add-ZipEntry -Archive $archive -Name 'docProps/core.xml' -Content $coreXml
Add-ZipEntry -Archive $archive -Name 'docProps/app.xml' -Content $appXml

$archive.Dispose()
$fileStream.Dispose()

Write-Host "Created DOCX: $OutputPath"
