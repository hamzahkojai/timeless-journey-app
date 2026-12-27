# Stiker potong

Cara `public/stickers/cut` dibuat, dalam satu folder kerja yang kosong:

1. `dl.py` ambil gambar karya Met dari `gs://gcs-public-data--met` (domain awam, CC0). `sel.py` ialah senarainya.
2. `cut.py 0` cari bentuk benda dalam gambar dengan ISNet (`onnx-community/ISNet-ONNX` di Hugging Face, simpan sebagai `i.onnx`). Hasilnya dalam `mask2/`.
3. `fin.py <tema>` potong dan beri tepi putih. Untuk `gaya`, bahagian bawah kad (jenama rokok) dibuang dari mask dulu.
4. `eph.js` lukis tiket, reben, setem dan lain-lain, `fin2.py` beri tepi.
5. `install.py` buang yang potongannya tak elok, simpan ke app, dan tulis senarai pek serta sumber. Perlu `pd.pkl`, jadual objek domain awam dari set data `metmuseum/openaccess` di Hugging Face.
