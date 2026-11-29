"""Katalog produk simulasi (61 varian). Struktur mengikuti sheet Product_Master."""
# (product, group, [(variant, sku, buy, sell_pos, sell_online)], unit)
def _v(prefix, rows):
    return [(n, f"{prefix}-{c}", b, p, o) for n, c, b, p, o in rows]

CATALOG = [
 ("Buket Artificial","Buket","pcs",_v("BKT-ART",[("Size XL (35 tangkai)","XL",260000,395000,410000),("Size L (25 tangkai)","L",190000,295000,310000),
   ("Size M (15 tangkai)","M",120000,195000,205000),("Size S (10 tangkai)","S",75000,125000,135000),("Size XS (5 tangkai)","XS",42000,75000,80000),("Mini Bunga Tangan","MN",25000,45000,50000)])),
 ("Buket Mawar","Buket","pcs",_v("BKT-MWR",[("Size XL (35 tangkai)","XL",450000,690000,715000),("Size L (25 tangkai)","L",330000,520000,540000),
   ("Size M (15 tangkai)","M",210000,340000,355000),("Size S (5 tangkai)","S",75000,125000,135000),("Size XS (3 tangkai)","XS",48000,85000,90000),("Premium Red Rose","PR",600000,900000,935000)])),
 ("Buket Fresh Flower","Buket","pcs",_v("BKT-FRS",[("Size L","L",360000,560000,585000),("Size M","M",240000,390000,410000),("Size S","S",150000,250000,265000),
   ("Size XS","XS",90000,155000,165000),("Custom Fresh","CS",300000,480000,500000)])),
 ("Buket Uang","Buket","pcs",_v("BKT-UNG",[("Isi Rp50.000","50",50000,0,0),("Isi Rp100.000","100",100000,0,0),("Isi Rp200.000","200",200000,0,0),
   ("Isi Rp300.000","300",300000,0,0),("Isi Rp500.000","500",500000,0,0),("Isi Rp1.000.000+","1M",1000000,0,0)])),
 ("Buket Wisuda Boneka","Buket","pcs",_v("BKT-WSD",[("Boneka Besar","BS",180000,285000,300000),("Boneka Sedang","SD",125000,205000,215000),
   ("Boneka Kecil","KC",85000,145000,155000),("Boneka + Cokelat","CK",150000,245000,260000),("Wisuda Premium","PM",260000,410000,430000)])),
 ("Buket Snack","Buket","pcs",_v("BKT-SNK",[("Size L","L",170000,265000,280000),("Size M","M",110000,180000,190000),("Size S","S",70000,120000,128000),
   ("Snack Cokelat","CK",95000,155000,165000),("Snack Ekonomis","EK",50000,85000,90000)])),
 ("Bloombox","Bloombox","pcs",_v("BLM",[("Size L","L",300000,470000,490000),("Size M","M",200000,325000,340000),("Size S","S",120000,200000,210000),("Mini","MN",75000,125000,135000)])),
 ("Bunga Satuan","Bunga Satuan","tangkai",_v("BGS",[("Mawar Merah","MWR",5500,12000,13000),("Lily","LLY",9000,18000,19500),("Tulip","TLP",11000,22000,23500),("Baby Breath","BBR",6500,14000,15000)])),
 ("Jasa Hias Seserahan","Jasa Dekorasi","paket",_v("DEK-SRH",[("Hias Standar","STD",0,0,0),("Hias Premium","PRM",0,0,0)])),
 ("Dekorasi Mobil Pengantin","Jasa Dekorasi","paket",_v("DEK-MBL",[("Paket Sederhana","SDH",0,0,0),("Paket Lengkap","LKP",0,0,0)])),
 ("Dekorasi Papan Akrilik","Jasa Dekorasi","paket",_v("DEK-AKR",[("Papan Akrilik Custom","CST",0,0,0)])),
 ("Sewa Standing Flower","Sewa","pcs",_v("SWA-STF",[("Standing Flower Besar","BS",0,0,0),("Standing Flower Kecil","KC",0,0,0)])),
 ("Sewa Kotak Seserahan","Sewa","pcs",_v("SWA-KSR",[("Kotak Seserahan Hias","HS",0,0,0)])),
]
# Bahan pendukung: (nama, sku, unit, buy, opening, min, usage_mean_week, season_weight)
BAHAN = [
 ("Kertas Kado","BHN-KRT","lembar",1800,300,150,95),("Pita Satin","BHN-PTA","meter",800,120,60,70),
 ("Kertas Cellophane","BHN-CLP","lembar",2200,150,80,60),("Kawat Bunga","BHN-KWT","ikat",9500,10,5,3),
 ("Kartu Ucapan","BHN-KTU","pcs",1500,100,50,22),("Isolasi Dobel","BHN-ISL","pcs",6500,12,6,2),
 ("Lem Tembak Refill","BHN-LEM","pak",21000,12,6,2),("Foam Floral","BHN-FMF","pcs",8500,40,20,9),
 ("Boneka Wisuda","BHN-BNK","pcs",32000,30,15,8),("Aneka Snack","BHN-SNK","pak",45000,0,0,0),
 ("Bunga Artificial Mix","BHN-ART","ikat",14000,0,0,0),("Kotak Hampers","BHN-BOX","box",13500,0,0,0)]
