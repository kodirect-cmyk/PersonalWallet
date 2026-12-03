# 🗺️ Personal Wallet — UI Map

แผนผังตำแหน่งหน้าจอ แท็บ ฟอร์ม Modal และ Element ID สำคัญ สำหรับใช้อ้างอิงเวลาแก้ไข UI หรือ Logic

---

## 1. โครงสร้างหลัก & แถบนำทาง (Shell & Navigation)
- **Header (`app-header`):** ชื่อแอป `Personal Wallet v2.8`, ป้ายสถานะ `#dbStatusBadge`
- **Navigation Tabs (`nav-tabs-six`):**
  1. `#tabCalc` $\rightarrow$ `#pageCalc` (จดบัญชี)
  2. `#tabCalendar` $\rightarrow$ `#pageCalendar` (ปฏิทิน)
  3. `#tabInvest` $\rightarrow$ `#pageInvest` (ลงทุน)
  4. `#tabSum` $\rightarrow$ `#pageSummary` (สรุปยอด)
  5. `#tabAssets` $\rightarrow$ `#pageAssets` (ทรัพย์สิน)
  6. `#tabOptions` $\rightarrow$ `#pageOptions` (สำรองข้อมูล)
- **Bottom Bar (`bottom-bar`):**
  - `#totalBalance` (เงินสดพร้อมใช้รวม)
  - `#bottomSafeSpend` (เหลือใช้จริง Safe-to-Spend)
  - `#bottomSp500` (เงินลงทุนทั้งหมด)

---

## 2. รายละเอียดแต่ละแท็บ (Tabs Detail)

### Tab 1: จดบัญชี (`#pageCalc`)
- `#dueAlertBanner`: แถบแจ้งเตือนงวดผ่อน/บิลรอชำระเดือนนี้
- `#micBtn`, `#expr`, `#display`: ปุ่มพูดด้วยเสียงและหน้าจอเครื่องคิดเลข
- `#btnExp`, `#btnInc`, ปุ่มโอน: เลือกประเภทธุรกรรม
- `#category`, `#txDate`, `#txAccount`, `#note`, `#noteClearBtn`: ฟอร์มกรอกรายการ
- `#quickShortcutBar`: แถบปุ่มลัด 3 ปุ่มตามประเภทที่เลือก
- `#recentHistoryCollapse`, `#historyList`, `#recentHistoryCount`: รายการล่าสุด (พับ/กางได้)

### Tab 2: ปฏิทิน (`#pageCalendar`)
- `#calendarMonthLabel`, `#calendarGrid`: ปฏิทินรายเดือนพร้อมจุดสีแยกประเภทและวันครบกำหนด
- `#selectedDayLabel`, `#selectedDayTotal`, `#calendarTransactions`: รายการของวันที่เลือก

### Tab 3: ลงทุน (`#pageInvest`)
- `#investAsset`, `#investAccount`, `#investAmount`, `#investDate`, `#investNote`: ฟอร์มบันทึก DCA
- `#investGrandTotal`, `#investmentBars`, `#investmentHistory`: สัดส่วนพอร์ตและประวัติลงทุน

### Tab 4: สรุปยอด (`#pageSummary`)
- `#copyAiSummaryBtn`: ปุ่มคัดลอกสรุปข้อมูลทั้งหมดลงคลิปบอร์ดสำหรับคุยกับ AI (`buildDynamicFinancialSummaryText`)
- `#summaryAvailable`, `#safeSpendBreakdown`: การ์ด Safe-to-Spend
- `#summaryCashReady`, `#summarySp500`, `#summaryPending`, `#summaryRecurringDue`, `#summaryTotalDebt`: การ์ดยอดคงเหลือและภาระ
- `#monthInc`, `#monthExp`, `#monthNet`: กระแสเงินสดเฉพาะเดือนนี้
- `#sumInstCollapse` (`#dashboardInstallmentTable`), `#sumRecCollapse` (`#dashboardRecurringTable`): ตารางผ่อนและรายการจ่ายประจำแบบพับ/กาง
- `#categoryBars`: สัดส่วนรายจ่ายแยกหมวดหมู่
- `#dashPeriodFilter`, `#dashInsightCard`, `#dashDonutContainer`, `#dashIncomeExpenseChart`, `#dashWealthTrendChart`: แดชบอร์ดกราฟ SVG

### Tab 5: ทรัพย์สิน (`#pageAssets`)
- `#assetTotal`, `#liabilityTotal`, `#netAssetTotal`: ภาพรวมทรัพย์สิน หนี้สิน ความมั่งคั่งสุทธิ
- `#assetInstCollapse` (`#installmentSummaryCards`, `#pendingLiabilityTotal`): ตารางผ่อนชำระ
- `#assetRecCollapse` (`#recurringBillsCards`, `#recurringMonthlyTotal`): รายการจ่ายประจำ (รายวัน / รายสัปดาห์ / รายเดือน)
- `#assetAccCollapse` (`#accountGroups`, `#accountDetail`): บัญชีเงินสดพร้อมใช้ + ลิ้นชัก 3 ปุ่ม
- `#assetInvCollapse` (`#investmentAssetGroups`): พอร์ตลงทุนแยกกองทุน + ลิ้นชัก 3 ปุ่ม

### Tab 6: สำรองข้อมูล & ตั้งค่า (`#pageOptions`)
- `#optBackupCollapse` (`#backupStatsBox`, `#restoreFileInput`): Backup JSON, Export CSV, Restore JSON
- `#optReserveCollapse` (`#fixedMonthlyReserve`): ตั้งเงินกันสำรองฉุกเฉิน และรีเซ็ตค่าเริ่มต้น
- `#quickShortcutSettingsCollapse` (`#quickShortcutSettings`): ตั้งค่าแสดง/ซ่อนปุ่มลัด และแก้ปุ่มลัดทั้ง 9 ปุ่ม
- `#keywordSettingsCollapse` (`#keywordSubTabs`, `#keywordGroups`): จัดการหมวดหมู่และ Keyword เสียงพูด

---

## 3. หน้าต่าง Modal ทั้งหมด (Modals)
- **`#allHistoryModal`:** ค้นหา กรองประเภท/เดือน และดูประวัติทั้งหมด (`#histSearchInput`, `#histTypeFilter`, `#histMonthFilter`, `#allHistoryList`)
- **`#txEditorModal`:** เพิ่มรายการย้อนหลัง / แก้ไขรายการเดิม (`#txEditId`, `#txEditType`, `#txEditAmount`, `#txEditDate`, `#txEditCategory`, `#txEditAccount`, `#txEditFromAccount`, `#txEditToAccount`, `#txEditNote`)
- **`#recurringModal`:** เพิ่ม/แก้ไขรายการจ่ายประจำ (`#recurringEditId`, `#recurringName`, `#recurringFrequency`, `#recurringAmount`, `#recurringDay`, `#recurringWeekday`, `#recurringTxType`, `#recurringCategory`, `#recurringNextDue`, `#recurringNote`)
- **`#liabilityModal`:** เพิ่ม/แก้ไขสัญญาผ่อนชำระ (`#liabilityEditId`, `#liabilityName`, `#liabilityTotalInstallments`, `#liabilityPaidCount`, `#liabilityAmount`, `#liabilityLastAmount`, `#liabilityDay`, `#liabilityNextDue`, `#liabilityNote`)
- **`#transferModal`:** โอนเงินระหว่างบัญชี (`#transferCategory`, `#transferFrom`, `#transferTo`, `#transferAmount`, `#transferDate`, `#transferNote`)
- **`#accountModal`:** เพิ่ม/แก้ไขบัญชีเงินสด (`#accountEditId`, `#accountName`, `#accountType`, `#accountOpening`)

---

## 4. สถานะการพับ/กางเริ่มต้น (Collapsible Default States)
- ทุกหัวข้อที่มีปุ่มกดเลื่อนเปิด/ปิด (`#recentHistoryCollapse`, `#sumInstCollapse`, `#sumRecCollapse`, `#assetInstCollapse`, `#assetRecCollapse`, `#assetAccCollapse`, `#assetInvCollapse`, `#optBackupCollapse`, `#optReserveCollapse`, `#quickShortcutSettingsCollapse`, `#keywordSettingsCollapse` รวมถึงลิ้นชัก 3 ปุ่มในหน้าทรัพย์สิน) มีค่าเริ่มต้นเป็น **ซ่อน (`display:none`)** ทั้งหมด
