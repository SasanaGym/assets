/**
 * customer.js — halaman Bangkok Muaythai › Customer Gym.
 *
 * Dipecah dari themes/modern/js/sasana.js: bootstrap DataTables (bagian "1")
 * dan aksi hapus (bagian "2. Hapus customer"). View customer-form.php tidak
 * punya hook JS; customer-detail.php hanya butuh #table-checkin (bagian
 * "Riwayat check-in"), .btn-period (ubah periode membership), dan
 * .btn-change-package (ganti paket membership).
 *
 * PENTING: inisialisasi DataTables #table-checkin ADA DI SINI, bukan di dalam
 * view. <script> inline di view dieksekusi sebelum jQuery dimuat (jQuery ada
 * di footer), sehingga `$(...)` di sana selalu gagal dengan "$ is not defined".
 *
 * CATATAN PEMECAHAN MODUL
 * Blok "DataTables server-side" di bawah ini generik: dipakai juga oleh
 * merchandise, package, purchase, dan sale. Sesuai keputusan, blok itu
 * DISALIN ke tiap berkas modul alih-alih ditaruh di berkas bersama — jadi
 * perbaikan bug di sana harus diterapkan ke semua <modul>.js yang punya
 * tabel. Biarkan blok itu identik antar berkas supaya mudah di-diff.
 * Panel pencarian "#dt-filter" (bagian "1b" di sasana.js) TIDAK disalin ke
 * sini karena customer-result.php tidak punya panel itu; hanya purchase dan
 * sale yang memakainya.
 *
 * Bergantung pada (semuanya dimuat partials/scripts.php lebih dulu):
 *   jQuery, DataTables + dataTables.bootstrap5, Swal (sweetalert2),
 *   module_url, csrfName
 *
 * Hook dari view/controller:
 *   #table-result        — tabel target (customer-result.php)
 *   #dataTables-column   — definisi kolom (JSON)
 *   #dataTables-setting   — opsi tambahan DataTables (JSON)
 *   #dataTables-url      — endpoint sasana/customer/getDataDT
 *   .btn-delete          — dirender Customer::getDataDT(), punya
 *                          data-id & data-delete-title
 *   .btn-period          — dirender customer-detail.php hanya untuk
 *                          admin/owner; punya data-activation-id, data-start,
 *                          data-end, data-package. POST ke
 *                          sasana/customer/updatePeriod.
 *   .btn-change-package  — dirender customer-detail.php hanya untuk
 *                          admin/owner; punya data-activation-id,
 *                          data-package-id, data-package-name, data-start,
 *                          data-used, data-price. Daftar paket tujuan dibaca
 *                          dari #package-options (JSON). POST ke
 *                          sasana/customer/changePackage.
 */
(function () {
  "use strict";

  /* ==================================================================
   * BLOK BERSAMA — DataTables server-side. JAGA IDENTIK antar modul:
   * disalin ke customer.js, merchandise.js, package.js, purchase.js,
   * sale.js, dan reminder.js. Mengubah di satu berkas berarti mengubah di semuanya.
   * ================================================================== */
  var csrfName =
    typeof window.csrfName !== "undefined" ? window.csrfName : "csrf_test_name";

  var dataTable = null;

  function csrfToken() {
    return $('meta[name="' + csrfName + '"]').attr("content") || "";
  }

  function notify(icon, title) {
    if (typeof Swal !== "undefined") {
      Swal.fire({ icon: icon, title: title, showCloseButton: true });
    } else {
      alert(title);
    }
  }

  // Isi <span id="..."> yang dipakai view untuk mengirim JSON ke JS.
  function jsonFrom(selector) {
    var raw = $(selector).html();
    if (typeof raw !== "string" || !raw.length) {
      return null;
    }
    return JSON.parse(raw);
  }

  function reloadTable() {
    if (dataTable) {
      dataTable.draw(false);
    }
  }

  /* ------------------------------------------------------------------
   * DataTables server-side
   * ------------------------------------------------------------------ */
  function initDataTable() {
    if (!$("#table-result").length) {
      return;
    }

    var settings = {
      processing: true,
      serverSide: true,
      scrollX: true,
      ajax: {
        url: $("#dataTables-url").text(),
        type: "POST",
        data: function (d) {
          d[csrfName] = csrfToken();
          // Panel "Pencarian" (opsional per halaman): seluruh input di dalam
          // #dt-filter ikut pada tiap request sehingga filter tetap terpasang
          // saat ganti halaman atau urutan kolom.
          $("#dt-filter")
            .find("input, select")
            .each(function () {
              var name = $(this).attr("name");
              if (!name || name === csrfName) return;
              if (
                ($(this).is(":checkbox") || $(this).is(":radio")) &&
                !$(this).is(":checked")
              ) {
                return;
              }
              d[name] = $(this).val();
            });
        },
      },
      columns: jsonFrom("#dataTables-column") || [],
    };

    var extra = jsonFrom("#dataTables-setting");
    if (extra) {
      for (var key in extra) {
        settings[key] = extra[key];
      }
    }

    dataTable = $("#table-result").DataTable(settings);
  }
  /* ============ AKHIR BLOK BERSAMA — DataTables server-side ============ */

  /* ------------------------------------------------------------------
   * Hapus customer
   * ------------------------------------------------------------------ */
  function bindDelete() {
    // Tombol dirender ulang DataTables setiap draw, jadi harus didelegasikan.
    $("#table-result").on("click", ".btn-delete", function () {
      var id = $(this).data("id");
      var title = $(this).data("delete-title") || "Hapus data ini?";
      var deleteUrl =
        (typeof module_url !== "undefined" ? module_url : "") + "/delete";

      if (typeof Swal === "undefined") {
        return;
      }

      Swal.fire({
        title: "Konfirmasi Hapus",
        html: title,
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: '<i class="fas fa-trash me-1"></i> Ya, hapus',
        cancelButtonText: '<i class="fas fa-times me-1"></i> Batal',
        buttonsStyling: false,
        customClass: {
          confirmButton: "btn btn-danger px-3 me-2",
          cancelButton: "btn btn-secondary px-3",
          popup: "rounded-3 shadow",
        },
      }).then(function (result) {
        if (!result.isConfirmed) {
          return;
        }

        var data = { id: id, delete: 1 };
        data[csrfName] = csrfToken();

        $.ajax({
          type: "POST",
          url: deleteUrl,
          dataType: "json",
          data: data,
          success: function (res) {
            notify(res.status === "ok" ? "success" : "error", res.message);
            if (res.status === "ok") {
              reloadTable();
            }
          },
          error: function () {
            notify("error", "Terjadi kesalahan saat menghapus data");
          },
        });
      });
    });
  }

  /* ------------------------------------------------------------------
   * Riwayat check-in customer (customer-detail.php)
   * ------------------------------------------------------------------ */
  function initCheckinTable() {
    var $tbl = $("#table-checkin");
    if (!$tbl.length || $.fn.DataTable.isDataTable("#table-checkin")) {
      return;
    }

    $tbl.DataTable({
      order: [[1, "desc"]],
      pageLength: 5,
      lengthMenu: [
        [5, 10, 25, 50, -1],
        [5, 10, 25, 50, "Semua"],
      ],
      language: {
        search: "Cari:",
        searchPlaceholder: "Cari check-in...",
        lengthMenu: "Tampilkan _MENU_ data",
        info: "Menampilkan _START_ s/d _END_ dari _TOTAL_ data",
        infoEmpty: "Menampilkan 0 data",
        infoFiltered: "(disaring dari _MAX_ total)",
        zeroRecords: "Tidak ditemukan data yang cocok",
        emptyTable: "Belum ada riwayat check-in",
        paginate: {
          first: "Awal",
          last: "Akhir",
          next: "Berikutnya",
          previous: "Sebelumnya",
        },
      },
      columnDefs: [{ targets: 0, orderable: false, searchable: false }],
      drawCallback: function (settings) {
        var api = this.api();
        var startIndex = api.context[0]._iDisplayStart;
        api
          .column(0, { page: "current" })
          .nodes()
          .each(function (cell, i) {
            cell.innerHTML = startIndex + i + 1;
          });
      },
    });
  }

  /* ------------------------------------------------------------------
   * Ubah periode membership (customer-detail.php)
   *
   * Tombolnya hanya dirender untuk admin/owner (gate-nya di server:
   * Customer::canManageMembership()), jadi di sini cukup menangani klik.
   * ------------------------------------------------------------------ */
  function bindPeriod() {
    $("body").on("click", ".btn-period", function () {
      var activationId = $(this).data("activation-id");
      var start = $(this).data("start") || "";
      var end = $(this).data("end") || "";
      var pkg = $(this).data("package") || "";

      if (!activationId || typeof Swal === "undefined") {
        return;
      }

      var url =
        (typeof module_url !== "undefined" ? module_url : "") + "/updatePeriod";

      // Teks paket di-escape lewat jQuery sebelum disisipkan ke HTML Swal.
      var packageLabel = $("<div>").text(pkg).html();

      Swal.fire({
        title: "Ubah Periode Membership",
        icon: "question",
        html:
          '<div class="text-start p-3 mb-3 bg-light rounded border">' +
          '<div class="fw-bold fs-6 text-primary">' +
          packageLabel +
          "</div>" +
          "</div>" +
          '<div class="text-start mb-2">' +
          '<label for="swal_period_start" class="form-label fw-semibold mb-1">Tanggal Mulai</label>' +
          '<input type="date" id="swal_period_start" class="form-control" value="' +
          start +
          '">' +
          "</div>" +
          '<div class="text-start mb-1">' +
          '<label for="swal_period_end" class="form-label fw-semibold mb-1">Tanggal Selesai</label>' +
          '<input type="date" id="swal_period_end" class="form-control" value="' +
          end +
          '">' +
          '<small class="text-muted">Masa berlaku membership mengikuti tanggal ini.</small>' +
          "</div>",
        showCancelButton: true,
        confirmButtonText: '<i class="fas fa-save me-1"></i> Simpan',
        cancelButtonText: '<i class="fas fa-times me-1"></i> Batal',
        buttonsStyling: false,
        customClass: {
          confirmButton: "btn btn-primary px-3 me-2",
          cancelButton: "btn btn-secondary px-3",
          popup: "rounded-3 shadow",
        },
        preConfirm: function () {
          var startVal = $("#swal_period_start").val();
          var endVal = $("#swal_period_end").val();

          if (!startVal || !endVal) {
            Swal.showValidationMessage(
              "Tanggal mulai dan tanggal selesai wajib diisi"
            );
            return false;
          }

          // Aturan yang sama dengan sisi server; dicek di sini supaya
          // admin tidak perlu menunggu round-trip untuk salah urutan.
          if (endVal < startVal) {
            Swal.showValidationMessage(
              "Tanggal selesai tidak boleh lebih awal dari tanggal mulai"
            );
            return false;
          }

          return { start: startVal, end: endVal };
        },
      }).then(function (result) {
        if (!result.isConfirmed) {
          return;
        }

        var data = {
          activation_id: activationId,
          start_date: result.value.start,
          end_date: result.value.end,
        };
        data[csrfName] = csrfToken();

        $.ajax({
          type: "POST",
          url: url,
          dataType: "json",
          data: data,
          success: function (res) {
            notify(res.status === "ok" ? "success" : "error", res.message);
            if (res.status !== "ok") {
              return;
            }
            // Periode tampil di beberapa tempat (membership aktif, riwayat,
            // badge status) — muat ulang halaman daripada menyusun ulang
            // semuanya dari JS.
            setTimeout(function () {
              window.location.reload();
            }, 900);
          },
          error: function () {
            notify("error", "Terjadi kesalahan saat mengubah periode");
          },
        });
      });
    });
  }

  /* ------------------------------------------------------------------
   * Ganti paket membership (customer-detail.php)
   *
   * Tombolnya hanya dirender untuk admin/owner (gate-nya di server:
   * Customer::canManageMembership()), jadi di sini cukup menangani klik.
   * Daftar paket tujuan dikirim view lewat #package-options (JSON), sama
   * seperti pola #dataTables-column.
   *
   * Pratinjau periode & sisa kuota dihitung di sini supaya admin melihat
   * akibatnya SEBELUM menyimpan: ganti ke paket berdurasi lebih pendek bisa
   * membuat membership langsung kedaluwarsa, dan ganti ke kuota lebih kecil
   * bisa ditolak server.
   * ------------------------------------------------------------------ */

  // Escape teks untuk disisipkan ke HTML Swal.
  function escapeHtml(value) {
    return $("<div>").text(value === null || value === undefined ? "" : String(value)).html();
  }

  function parseIsoDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) {
      return null;
    }
    return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  }

  function addDays(date, days) {
    var copy = new Date(date.getTime());
    copy.setDate(copy.getDate() + days);
    return copy;
  }

  function formatDate(date) {
    return (
      ("0" + date.getDate()).slice(-2) +
      "/" +
      ("0" + (date.getMonth() + 1)).slice(-2) +
      "/" +
      date.getFullYear()
    );
  }

  function formatRupiah(value) {
    return "Rp " + Number(value || 0).toLocaleString("id-ID", { maximumFractionDigits: 0 });
  }

  function bindChangePackage() {
    $("body").on("click", ".btn-change-package", function () {
      var $btn = $(this);
      var activationId = $btn.data("activation-id");
      var currentId = String($btn.data("package-id") || "");
      var currentName = $btn.data("package-name") || "-";
      var start = $btn.data("start") || "";
      var used = parseInt($btn.data("used"), 10) || 0;
      var price = $btn.data("price");
      var options = jsonFrom("#package-options") || [];

      if (!activationId || !options.length || typeof Swal === "undefined") {
        return;
      }

      var url =
        (typeof module_url !== "undefined" ? module_url : "") +
        "/changePackage";

      var startDate = parseIsoDate(start);

      // Opsi paket: paket yang sedang dipakai tidak ditawarkan lagi (server
      // juga menolaknya, ini hanya supaya tidak bisa dipilih).
      var optionHtml = "";
      var firstAvailable = "";
      options.forEach(function (pkg) {
        var isCurrent = String(pkg.id) === currentId;
        var quotaLabel =
          pkg.type === "unlimited"
            ? "Unlimited"
            : (pkg.quota_visits || 0) + "x kunjungan";
        var label =
          pkg.name +
          " — " +
          quotaLabel +
          " / " +
          pkg.duration_days +
          " hari — " +
          formatRupiah(pkg.price);

        optionHtml +=
          '<option value="' +
          pkg.id +
          '"' +
          (isCurrent ? " disabled" : "") +
          ">" +
          escapeHtml(label) +
          (isCurrent ? " (dipakai)" : "") +
          "</option>";

        if (!isCurrent && firstAvailable === "") {
          firstAvailable = String(pkg.id);
        }
      });

      if (firstAvailable === "") {
        notify("info", "Tidak ada paket lain yang bisa dipilih");
        return;
      }

      Swal.fire({
        title: "Ganti Paket Membership",
        icon: "question",
        width: 560,
        html:
          '<div class="text-start p-3 mb-3 bg-light rounded border">' +
          '<div class="small text-muted">Paket sekarang</div>' +
          '<div class="fw-bold fs-6 text-primary">' +
          escapeHtml(currentName) +
          "</div>" +
          '<div class="small text-muted mt-1">Kunjungan terpakai: ' +
          used +
          " kali</div>" +
          "</div>" +
          '<div class="text-start mb-2">' +
          '<label for="swal_pkg_id" class="form-label fw-semibold mb-1">Paket Baru</label>' +
          '<select id="swal_pkg_id" class="form-select">' +
          optionHtml +
          "</select>" +
          "</div>" +
          '<div class="text-start mb-3 p-2 rounded border bg-light small" id="swal_pkg_preview"></div>' +
          '<div class="text-start mb-1">' +
          '<label for="swal_pkg_price" class="form-label fw-semibold mb-1">Nominal Dibayar</label>' +
          '<input type="number" min="0" step="1000" id="swal_pkg_price" class="form-control" value="' +
          escapeHtml(price) +
          '">' +
          '<small class="text-muted">Hanya ubah bila ada selisih pembayaran. ' +
          "Nominal ini juga dipakai laporan tutup kasir pada tanggal pembelian.</small>" +
          "</div>",
        showCancelButton: true,
        confirmButtonText: '<i class="fas fa-exchange-alt me-1"></i> Ganti',
        cancelButtonText: '<i class="fas fa-times me-1"></i> Batal',
        buttonsStyling: false,
        customClass: {
          confirmButton: "btn btn-primary px-3 me-2",
          cancelButton: "btn btn-secondary px-3",
          popup: "rounded-3 shadow",
        },
        didOpen: function () {
          $("#swal_pkg_id").val(firstAvailable);
          renderPreview();
          $("#swal_pkg_id").on("change", renderPreview);
        },
        preConfirm: function () {
          var packageId = $("#swal_pkg_id").val();
          var priceVal = $("#swal_pkg_price").val();

          if (!packageId) {
            Swal.showValidationMessage("Paket baru wajib dipilih");
            return false;
          }

          if (String(packageId) === currentId) {
            Swal.showValidationMessage("Pilih paket yang berbeda");
            return false;
          }

          if (priceVal !== "" && (isNaN(Number(priceVal)) || Number(priceVal) < 0)) {
            Swal.showValidationMessage("Nominal dibayar tidak valid");
            return false;
          }

          return { packageId: packageId, price: priceVal };
        },
      }).then(function (result) {
        if (!result.isConfirmed) {
          return;
        }

        var data = {
          activation_id: activationId,
          package_id: result.value.packageId,
          price_paid: result.value.price,
        };
        data[csrfName] = csrfToken();

        $.ajax({
          type: "POST",
          url: url,
          dataType: "json",
          data: data,
          success: function (res) {
            notify(res.status === "ok" ? "success" : "error", res.message);
            if (res.status !== "ok") {
              return;
            }
            // Paket tampil di membership aktif, riwayat, dan riwayat check-in —
            // muat ulang halaman daripada menyusun ulang semuanya dari JS.
            setTimeout(function () {
              window.location.reload();
            }, 900);
          },
          error: function () {
            notify("error", "Terjadi kesalahan saat mengganti paket");
          },
        });
      });

      // Pratinjau: periode baru (mulai + durasi paket) dan sisa kuota.
      function renderPreview() {
        var id = String($("#swal_pkg_id").val());
        var pkg = null;

        for (var i = 0; i < options.length; i++) {
          if (String(options[i].id) === id) {
            pkg = options[i];
            break;
          }
        }

        var $preview = $("#swal_pkg_preview");
        if (!pkg) {
          $preview.text("");
          return;
        }

        var parts = [];

        if (startDate) {
          var endDate = addDays(startDate, Math.max(1, pkg.duration_days));
          parts.push(
            "Periode baru: <strong>" +
              formatDate(startDate) +
              " s/d " +
              formatDate(endDate) +
              "</strong>"
          );

          if (endDate < new Date()) {
            parts.push(
              '<span class="text-danger"><i class="fas fa-exclamation-triangle me-1"></i>' +
                "Masa berlaku paket ini sudah lewat — membership akan menjadi kedaluwarsa.</span>"
            );
          }
        }

        if (pkg.type === "unlimited") {
          parts.push("Kunjungan tanpa batas.");
        } else {
          var remaining = (pkg.quota_visits || 0) - used;
          if (remaining <= 0) {
            parts.push(
              '<span class="text-danger"><i class="fas fa-ban me-1"></i>Kuota paket ini (' +
                (pkg.quota_visits || 0) +
                " kunjungan) tidak cukup — sudah terpakai " +
                used +
                " kali.</span>"
            );
          } else {
            parts.push("Sisa kuota setelah ganti: <strong>" + remaining + " kunjungan</strong>.");
          }
        }

        $preview.html(parts.join("<br>"));
      }
    });
  }

  $(document).ready(function () {
    initDataTable();
    initCheckinTable();
    bindDelete();
    bindPeriod();
    bindChangePackage();
  });
})();
