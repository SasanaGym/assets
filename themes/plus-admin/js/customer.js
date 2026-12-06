/**
 * customer.js — halaman Bangkok Muaythai › Customer Gym.
 *
 * Dipecah dari themes/modern/js/sasana.js: bootstrap DataTables (bagian "1")
 * dan aksi hapus (bagian "2. Hapus customer"). View customer-form.php tidak
 * punya hook JS; customer-detail.php hanya butuh #table-checkin (bagian
 * "Riwayat check-in") dan .btn-period (ubah periode membership).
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
   * Customer::canUpdatePeriod()), jadi di sini cukup menangani klik.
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

  $(document).ready(function () {
    initDataTable();
    initCheckinTable();
    bindDelete();
  });
})();
