/**
 * login-as.js — halaman Bangkok Muaythai › Login Sebagai.
 *
 * Bergantung pada (dimuat partials/scripts.php lebih dulu):
 *   jQuery, DataTables + dataTables.bootstrap5, Swal (sweetalert2),
 *   base_url, csrfName, csrf.js (prefilter token)
 *
 * Hook dari view/controller:
 *   #table-result        — tabel target (login-as-result.php)
 *   #dataTables-column   — definisi kolom (JSON)
 *   #dataTables-setting  — opsi tambahan DataTables (JSON)
 *   #dataTables-url      — endpoint sasana/login-as/getDataDT
 *   .btn-login-as        — dirender Login_as::getDataDT(), punya data-id &
 *                          data-nama
 */
(function () {
	'use strict';

	/* ==================================================================
	 * BLOK BERSAMA — DataTables server-side. JAGA IDENTIK antar modul:
	 * disalin ke customer.js, merchandise.js, package.js, purchase.js,
	 * sale.js, reminder.js, trainer.js, dan login-as.js. Mengubah di satu
	 * berkas berarti mengubah di semuanya.
	 * ================================================================== */
	var csrfName =
		typeof window.csrfName !== 'undefined' ? window.csrfName : 'csrf_test_name';

	var dataTable = null;

	function csrfToken() {
		return $('meta[name="' + csrfName + '"]').attr('content') || '';
	}

	function notify(icon, title) {
		if (typeof Swal !== 'undefined') {
			Swal.fire({ icon: icon, title: title, showCloseButton: true });
		} else {
			alert(title);
		}
	}

	// Isi <span id="..."> yang dipakai view untuk mengirim JSON ke JS.
	function jsonFrom(selector) {
		var raw = $(selector).html();
		if (typeof raw !== 'string' || !raw.length) {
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
		if (!$('#table-result').length) {
			return;
		}

		var settings = {
			processing: true,
			serverSide: true,
			scrollX: true,
			ajax: {
				url: $('#dataTables-url').text(),
				type: 'POST',
				data: function (d) {
					d[csrfName] = csrfToken();
					// Panel "Pencarian" (opsional per halaman): seluruh input di dalam
					// #dt-filter ikut pada tiap request sehingga filter tetap terpasang
					// saat ganti halaman atau urutan kolom.
					$('#dt-filter')
						.find('input, select')
						.each(function () {
							var name = $(this).attr('name');
							if (!name || name === csrfName) return;
							if (
								($(this).is(':checkbox') || $(this).is(':radio')) &&
								!$(this).is(':checked')
							) {
								return;
							}
							d[name] = $(this).val();
						});
				}
			},
			columns: jsonFrom('#dataTables-column') || []
		};

		var extra = jsonFrom('#dataTables-setting');
		if (extra) {
			for (var key in extra) {
				settings[key] = extra[key];
			}
		}

		dataTable = $('#table-result').DataTable(settings);
	}
	/* ============ AKHIR BLOK BERSAMA — DataTables server-side ============ */

	function baseUrl() {
		var url = typeof base_url !== 'undefined' ? base_url : '/';
		return url.endsWith('/') ? url : url + '/';
	}

	function escapeHtml(text) {
		return $('<div/>').text(text).html();
	}

	/* ------------------------------------------------------------------
	 * Login sebagai user terpilih
	 * ------------------------------------------------------------------ */
	function bindImpersonate() {
		// Tombol dirender ulang DataTables setiap draw, jadi harus didelegasikan.
		$('#table-result').on('click', '.btn-login-as', function () {
			var id = $(this).data('id');
			var nama = String($(this).data('nama') || '');
			var url = baseUrl() + 'sasana/login-as/impersonate';

			if (typeof Swal === 'undefined') {
				return;
			}

			Swal.fire({
				title: 'Login sebagai ' + nama + '?',
				html:
					'Anda akan masuk sebagai <strong>' + escapeHtml(nama) + '</strong>.<br>' +
					'Anda dapat kembali ke akun administrator kapan saja lewat tombol di navbar.',
				icon: 'question',
				showCancelButton: true,
				confirmButtonText: 'Ya, login sebagai',
				cancelButtonText: 'Batal',
				buttonsStyling: false,
				customClass: {
					confirmButton: 'btn btn-primary px-3 me-2',
					cancelButton: 'btn btn-secondary px-3',
					popup: 'rounded-3 shadow'
				}
			}).then(function (result) {
				if (!result.isConfirmed) {
					return;
				}

				var data = { id_user: id };
				data[csrfName] = csrfToken();

				$.ajax({
					type: 'POST',
					url: url,
					dataType: 'json',
					data: data,
					success: function (res) {
						if (res.status === 'ok' && res.redirect) {
							window.location.href = res.redirect;
							return;
						}
						notify('error', res.message || 'Gagal login sebagai user');
					},
					error: function () {
						notify('error', 'Terjadi kesalahan saat login sebagai user');
					}
				});
			});
		});
	}

	$(document).ready(function () {
		initDataTable();
		bindImpersonate();
	});
})();
