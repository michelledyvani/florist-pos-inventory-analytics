"""Target kalibrasi: angka agregat yang dicetak di notebook 01 (profiling) dan 03 (EDA Michelle).
Dataset simulasi dibuat supaya agregat ini cocok persis. Bukan data asli."""
MONTHS = ["2025-09","2025-10","2025-11","2025-12","2026-01","2026-02",
          "2026-03","2026-04","2026-05","2026-06","2026-07","2026-08"]
# penjualan berstatus Completed per bulan
SALES_QTY  = [128,124,166,216,122,196,233,146,126,115,117,96]
SALES_TXN  = [81,87,113,131,83,145,169,92,92,88,91,69]
# arus kas operasional per bulan (Income = cash in, Expense = cash out)
CASH_IN  = [20112000,24567500,33698500,32107500,21657500,43678500,53158000,27201000,25009000,25191000,28245500,20316500]
CASH_OUT = [20332500,22210000,30822500,23486500,19626000,35383000,46998000,21037500,22082000,21928500,24442500,20083500]
INCOME_CAT = {  # kategori: (jumlah transaksi, total)
 "Penjualan Buket":(883,242013500),"Jasa Dekorasi":(85,50943500),"Penjualan Bloombox":(105,44246000),
 "Sewa Perlengkapan Acara":(59,10946000),"Penjualan Bunga Satuan":(133,6793500)}
# pengeluaran per kategori per bulan (urutan = MONTHS) dan jumlah baris
EXPENSE = {
 "Biaya Lain-lain":(7,[92000,121000,0,246000,247000,0,97000,0,118000,61000,0,0]),
 "Biaya Langsung Jasa Dekorasi":(85,[1900000,940000,2030000,1860000,1850000,500000,4010000,4230000,2500000,2020000,2890000,2400000]),
 "Biaya Operasional Sewa":(59,[235000,120000,245000,270000,195000,345000,215000,100000,125000,95000,20000,115000]),
 "Dana Isi Buket Uang":(242,[2650000,6300000,9125000,1275000,2075000,12775000,23150000,1600000,3475000,3625000,6200000,3200000]),
 "Gaji Karyawan":(24,[5000000]*12),
 "Iklan & Promosi":(12,[578000,1222000,981000,1112000,627000,1046000,788000,591000,685000,787000,615000,697000]),
 "Internet & Telepon":(12,[350000]*12),
 "Listrik & Air":(12,[513000,517000,610000,662000,691000,473000,576000,456000,499000,460000,667000,659000]),
 "Ongkos Kirim Pembelian":(58,[170000,185000,195000,410000,175000,100000,230000,305000,210000,310000,235000,160000]),
 "Pembelian Bahan Baku":(108,[5252500,4423500,7769500,8203500,4505500,10871000,7510000,5051500,5417000,6343500,5035000,3949500]),
 "Pembelian Barang Dagang":(64,[234000,163500,405000,633000,370500,216000,297000,414000,219000,72000,207000,81000]),
 "Refund Pelanggan":(24,[395000,0,1128000,446000,619000,835000,1695000,0,560000,0,180500,670000]),
 "Sewa Tempat":(12,[2500000]*12),
 "Transportasi Operasional":(12,[463000,368000,484000,519000,421000,372000,580000,440000,424000,305000,543000,302000]),
}
# produk terjual: (qty Completed, jumlah transaksi Completed)
PRODUCT_COMPLETED = {
 "Bunga Satuan":(415,129),"Buket Uang":(271,242),"Buket Mawar":(245,184),"Buket Fresh Flower":(181,150),
 "Buket Artificial":(167,146),"Bloombox":(116,103),"Sewa Standing Flower":(100,57),"Buket Wisuda Boneka":(98,80),
 "Buket Snack":(83,66),"Jasa Hias Seserahan":(46,21)}
# tiga produk sisanya masing-masing qty = transaksi (63 total); a+b+c=63
OTHER_PRODUCTS = {"Dekorasi Mobil Pengantin":31,"Dekorasi Papan Akrilik":30,"Sewa Kotak Seserahan":2}
STATUS = {"Completed":1241,"Cancelled":38,"Refunded":24}
REFUNDED_BY_PRODUCT = {"Buket":15,"Bloombox":2,"Bunga Satuan":4,"Jasa Dekorasi":3}
CHANNEL_ALL = {"POS":693,"Online":610}
CHANNEL_COMPLETED = {"POS":(658,939),"Online":(583,846)}
PAYMENT = {"Transfer Bank":683,"Tunai":668,"QRIS":421,"E-Wallet":225}
INV = {"Stock In":(172,19693),"Pemakaian Produksi":(582,None),"Penjualan":(133,None),"Susut/Rusak":(128,None),"Stok Opname":(6,None)}
INV_TOTALS = {"in":19693,"out":-19147,"adj":-286}
OPENING_SUM, CURRENT_SUM = 1503, 1763
CAPITAL = 20_000_000
CLOSING_BALANCE = 66_510_000
