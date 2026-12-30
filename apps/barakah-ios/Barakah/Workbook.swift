import Foundation

/// A real Excel workbook. The website's older Excel format does not open on
/// an iPhone, so the app writes its own from the same rows.
enum Workbook {
    struct Sheet: Decodable { let name: String; let rows: [[Cell]] }
    enum Cell: Decodable {
        case number(Double), text(String)
        init(from decoder: Decoder) throws {
            let value = try decoder.singleValueContainer()
            if let number = try? value.decode(Double.self) { self = .number(number) } else { self = .text((try? value.decode(String.self)) ?? "") }
        }
        var string: String { if case .text(let text) = self { text } else { "" } }
    }

    static func make(_ sheets: [Sheet]) -> Data {
        let main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
        let office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
        let package = "http://schemas.openxmlformats.org/package/2006"
        let kind = "application/vnd.openxmlformats-officedocument.spreadsheetml"
        let numbers = Array(1...max(sheets.count, 1))
        var file = Zip()
        file.add("[Content_Types].xml", "<Types xmlns=\"\(package)/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"\(kind).sheet.main+xml\"/><Override PartName=\"/xl/styles.xml\" ContentType=\"\(kind).styles+xml\"/>"
            + numbers.map { "<Override PartName=\"/xl/worksheets/sheet\($0).xml\" ContentType=\"\(kind).worksheet+xml\"/>" }.joined() + "</Types>")
        file.add("_rels/.rels", "<Relationships xmlns=\"\(package)/relationships\"><Relationship Id=\"rId1\" Type=\"\(office)/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>")
        file.add("xl/workbook.xml", "<workbook xmlns=\"\(main)\" xmlns:r=\"\(office)\"><sheets>"
            + zip(numbers, sheets).map { "<sheet name=\"\(escaped(String($1.name.prefix(31))))\" sheetId=\"\($0)\" r:id=\"rId\($0)\"/>" }.joined() + "</sheets></workbook>")
        file.add("xl/_rels/workbook.xml.rels", "<Relationships xmlns=\"\(package)/relationships\">"
            + numbers.map { "<Relationship Id=\"rId\($0)\" Type=\"\(office)/worksheet\" Target=\"worksheets/sheet\($0).xml\"/>" }.joined()
            + "<Relationship Id=\"rId0\" Type=\"\(office)/styles\" Target=\"styles.xml\"/></Relationships>")
        // Styles: 0 plain, 1 heading, 2 money.
        file.add("xl/styles.xml", "<styleSheet xmlns=\"\(main)\"><fonts count=\"2\"><font><sz val=\"11\"/><name val=\"Calibri\"/><family val=\"2\"/></font><font><b/><sz val=\"11\"/><color rgb=\"FFFFFFFF\"/><name val=\"Calibri\"/><family val=\"2\"/></font></fonts><fills count=\"3\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FF165C5F\"/></patternFill></fill></fills><borders count=\"1\"><border/></borders><cellStyleXfs count=\"1\"><xf/></cellStyleXfs><cellXfs count=\"3\"><xf xfId=\"0\"/><xf xfId=\"0\" fontId=\"1\" fillId=\"2\" applyFont=\"1\" applyFill=\"1\"/><xf xfId=\"0\" numFmtId=\"4\" applyNumberFormat=\"1\"/></cellXfs></styleSheet>")
        for (number, sheet) in zip(numbers, sheets) { file.add("xl/worksheets/sheet\(number).xml", page(sheet, main)) }
        return file.finished()
    }

    private static func page(_ sheet: Sheet, _ main: String) -> String {
        let heads = sheet.rows.first?.map(\.string) ?? []
        let widths = heads.indices.map { column in
            min(48, 4 + (sheet.rows.map { $0.indices.contains(column) ? max($0[column].string.count, 10) : 0 }.max() ?? 10))
        }
        let rows = sheet.rows.enumerated().map { index, row in
            let named = row.contains { money($0.string) }
            return "<row r=\"\(index + 1)\">" + row.enumerated().map { column, cell in
                switch cell {
                case .number(let value):
                    let style = named || (heads.indices.contains(column) && money(heads[column])) ? 2 : 0
                    return "<c s=\"\(style)\"><v>\(value)</v></c>"
                // Text stays text, so nothing typed into the ledger can run as a formula.
                case .text(let text): return "<c s=\"\(index == 0 ? 1 : 0)\" t=\"inlineStr\"><is><t xml:space=\"preserve\">\(escaped(text))</t></is></c>"
                }
            }.joined() + "</row>"
        }.joined()
        return "<worksheet xmlns=\"\(main)\"><sheetViews><sheetView workbookViewId=\"0\"><pane ySplit=\"1\" topLeftCell=\"A2\" activePane=\"bottomLeft\" state=\"frozen\"/></sheetView></sheetViews><cols>"
            + widths.enumerated().map { "<col min=\"\($0 + 1)\" max=\"\($0 + 1)\" width=\"\($1)\" customWidth=\"1\"/>" }.joined()
            + "</cols><sheetData>\(rows)</sheetData></worksheet>"
    }

    private static func money(_ label: String) -> Bool { label.contains("($)") || label.contains("(₹)") }

    private static func escaped(_ text: String) -> String {
        // Control characters are not allowed in these files.
        String(String.UnicodeScalarView(text.unicodeScalars.filter { $0.value >= 32 || $0 == "\n" || $0 == "\t" }))
            .replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;").replacingOccurrences(of: "\"", with: "&quot;")
    }
}

/// Just enough of the zip format for a workbook: files stored as they are.
private struct Zip {
    private var body = Data()
    private var index = Data()
    private var count = 0

    mutating func add(_ name: String, _ text: String) {
        let content = Data(("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n" + text).utf8)
        let path = Data(name.utf8)
        // Version, flags, method, time, date (1 January 1980), checksum, sizes.
        var facts = Data()
        for value in [20, 0x0800, 0, 0, 0x21] { facts.append(short: value) }
        facts.append(long: Self.checksum(content))
        facts.append(long: UInt32(content.count))
        facts.append(long: UInt32(content.count))
        facts.append(short: path.count)
        facts.append(short: 0)
        index.append(long: 0x0201_4b50)
        index.append(short: 20)
        index.append(facts)
        for _ in 0..<3 { index.append(short: 0) }
        index.append(long: 0)
        index.append(long: UInt32(body.count))
        index.append(path)
        body.append(long: 0x0403_4b50)
        body.append(facts)
        body.append(path)
        body.append(content)
        count += 1
    }

    func finished() -> Data {
        var file = body + index
        file.append(long: 0x0605_4b50)
        for value in [0, 0, count, count] { file.append(short: value) }
        file.append(long: UInt32(index.count))
        file.append(long: UInt32(body.count))
        file.append(short: 0)
        return file
    }

    private static func checksum(_ data: Data) -> UInt32 {
        var sum: UInt32 = 0xffff_ffff
        for byte in data {
            sum ^= UInt32(byte)
            for _ in 0..<8 { sum = sum & 1 == 1 ? sum >> 1 ^ 0xedb8_8320 : sum >> 1 }
        }
        return ~sum
    }
}

private extension Data {
    mutating func append(short value: Int) { append(contentsOf: [UInt8(value & 255), UInt8(value >> 8 & 255)]) }
    mutating func append(long value: UInt32) { for shift in stride(from: 0, to: 32, by: 8) { append(UInt8(value >> UInt32(shift) & 255)) } }
}
