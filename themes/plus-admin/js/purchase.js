/**
 * purchase.js — halaman Bangkok Muaythai › Pembelian Paket & Aktivasi.
 *
 * Dipecah dari themes/modern/js/sasana.js, mencakup bagian:
 *   1   bootstrap DataTables            (purchase-result.php)
 *   1b  panel pencarian #dt-filter      (purchase-result.php)
 *   4   aktivasi membership             (purchase-result.php & activation-result.php)
 *   6   ringkasan paket di form         (purchase-form.php)
 *   10  typeahead customer              (purchase-form.php)
 *   11  modal tambah customer           (purchase-form.php)
 *
 * TIDAK disalin dari sasana.js (kode mati, lihat laporan pemecahan):
 *   - select2 pada #customer_id: <select> itu sudah dikomentari di
 *     purchase-form.php, diganti typeahead #customer_name.
 *   - initMerchandiseTypeahead untuk #merchandise_name: tidak ada view yang
 *     punya id itu; kasir penjualan memakai #sale_merchandise_name (sale.js).
 *
 * Bergantung pada (semuanya dimuat partials/scripts.php lebih dulu):
 *   jQuery, DataTables + dataTables.bootstrap5, typeahead.bundle,
 *   Swal (sweetalert2), base_url, csrfName, rawbt.js (SasanaRawBt)
 *
 * Hook dari view/controller:
 *   #table-result       — tabel target          #dt-filter / -reset / -body
 *   #dataTables-url     — sasana/purchase/getDataDT
 *   .btn-activate       — Purchase::getDataDT() & activation-result.php,
 *                         punya data-id, data-customer, data-package
 *   .btn-cetak-bukti    — Purchase::getDataDT(), punya data-id
 *   .btn-cancel-purchase — Purchase::getDataDT() & activation-result.php,
 *                         punya data-id, data-cancel-mode (delete|cancel),
 *                         data-cancel-title (admin/owner saja)
 *   #package_id         — select paket; #price_paid & #package-summary ikut terisi
 *   #customer_name      — input typeahead; id masuk ke #customer_id_hidden
 *   #modal-customer-add — modal tambah customer (purchase-form.php); field
 *                         #new_customer_{name,phone,email}, error #customer-add-error
 *   sasanaPackageData, sasanaCustomerSearchUrl, sasanaCustomerAddUrl, sasanaActivateUrl
 */
(function () {
	'use strict';

	/* ==================================================================
	 * BLOK BERSAMA — DataTables server-side. JAGA IDENTIK antar modul:
	 * disalin ke customer.js, merchandise.js, package.js, purchase.js,
	 * sale.js, dan reminder.js. Mengubah di satu berkas berarti mengubah di semuanya.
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

	/* ==================================================================
	 * BLOK BERSAMA — panel pencarian #dt-filter. JAGA IDENTIK dengan
	 * sale.js; hanya purchase-result.php & sale-result.php punya panel ini.
	 * ================================================================== */
	function bindFilterPanel() {
		// Cari: muat ulang dari halaman pertama — hasil filter selalu dimulai
		// dari awal, bukan dari halaman yang sedang dibuka.
		$('#dt-filter').on('submit', function (e) {
			e.preventDefault();
			if (dataTable) dataTable.ajax.reload();
		});

		$('#dt-filter-reset').on('click', function () {
			var form = $('#dt-filter');
			// Hidden input dipakai sebagian halaman untuk nilai tetap — jangan ikut dikosongkan.
			form
				.find('input')
				.not('[type=hidden], [type=submit], [type=button]')
				.val('');
			form.find('select').val('');
			form.find('input:checkbox, input:radio').prop('checked', false);
			if (dataTable) dataTable.ajax.reload();
		});

		// Ikon chevron mengikuti status buka/tutup panel.
		$('#dt-filter-body')
			.on('show.bs.collapse', function () {
				$(this)
					.parent()
					.find('.card-header i')
					.removeClass('fa-chevron-down')
					.addClass('fa-chevron-up');
			})
			.on('hide.bs.collapse', function () {
				$(this)
					.parent()
					.find('.card-header i')
					.removeClass('fa-chevron-up')
					.addClass('fa-chevron-down');
			});
	}
	/* ============== AKHIR BLOK BERSAMA — panel #dt-filter ============== */

	function baseUrl() {
		var url = typeof base_url !== 'undefined' ? base_url : '/';
		return url.endsWith('/') ? url : url + '/';
	}

	function money(value) {
		return 'Rp ' + Number(value || 0).toLocaleString('id-ID');
	}

	/* ------------------------------------------------------------------
	 * Cetak bukti pembelian paket
	 * ------------------------------------------------------------------ */
	function bindPrintBukti() {
		$('body').on('click', '.btn-cetak-bukti', function () {
			var id = $(this).data('id');
			if (!id) {
				notify('warning', 'Data pembelian tidak ditemukan.');
				return;
			}

			SasanaRawBt.print(
				baseUrl() + 'sasana/purchase/buktiRawbt',
				{ id: id },
				'PrintBukti',
				notify
			);
		});
	}

	/* ------------------------------------------------------------------
	 * Aktivasi membership
	 * ------------------------------------------------------------------ */
	function bindActivate() {
		// Didelegasikan ke body: tombol muncul di tabel DataTables
		// (purchase-result) maupun di daftar statis (activation-result).
		$('body').on('click', '.btn-activate', function () {
			var id = $(this).data('id');
			var customer = $(this).data('customer') || '';
			var pkg = $(this).data('package') || '';
			var url =
				typeof sasanaActivateUrl !== 'undefined'
					? sasanaActivateUrl
					: baseUrl() + 'sasana/purchase/activate';

			if (typeof Swal === 'undefined') {
				return;
			}

			var today = new Date().toISOString().slice(0, 10);

			Swal.fire({
				title: 'Aktivasi Membership',
				icon: 'question',
				html:
					'<div class="text-start p-3 mb-3 bg-light rounded border">' +
					'<div class="fw-bold fs-6 text-primary mb-1">' + customer + '</div>' +
					'<div class="text-muted small">' + pkg + '</div>' +
					'</div>' +
					'<div class="text-start mb-2">' +
					'<label for="swal_start_date" class="form-label fw-semibold mb-1">Tanggal Mulai Membership</label>' +
					'<input type="date" id="swal_start_date" class="form-control" value="' + today + '">' +
					'<small class="text-muted">Masa berlaku paket dihitung mulai tanggal ini.</small>' +
					'</div>',
				showCancelButton: true,
				confirmButtonText: '<i class="fas fa-play me-1"></i> Aktifkan',
				cancelButtonText: '<i class="fas fa-times me-1"></i> Batal',
				buttonsStyling: false,
				customClass: {
					confirmButton: 'btn btn-primary px-3 me-2',
					cancelButton: 'btn btn-secondary px-3',
					popup: 'rounded-3 shadow'
				},
				preConfirm: function () {
					var dateVal = $('#swal_start_date').val();
					if (!dateVal) {
						Swal.showValidationMessage('Tanggal mulai wajib diisi');
						return false;
					}
					return dateVal;
				}
			}).then(function (result) {
				if (!result.isConfirmed) {
					return;
				}

				var data = { purchase_id: id, start_date: result.value };
				data[csrfName] = csrfToken();

				$.ajax({
					type: 'POST',
					url: url,
					dataType: 'json',
					data: data,
					success: function (res) {
						notify(res.status === 'ok' ? 'success' : 'error', res.message);
						if (res.status !== 'ok') {
							return;
						}
						// activation-result.php tidak punya DataTables — muat ulang halaman.
						if (dataTable) {
							reloadTable();
						} else {
							setTimeout(function () {
								window.location.reload();
							}, 1200);
						}
					},
					error: function () {
						notify('error', 'Terjadi kesalahan saat mengaktivasi membership');
					}
				});
			});
		});
	}

	/* ------------------------------------------------------------------
	 * Batalkan / hapus pembelian (admin/owner)
	 * ------------------------------------------------------------------ */
	function bindCancelPurchase() {
		// Didelegasikan ke document: tombol dipakai di tabel DataTables
		// (purchase-result) dan daftar aktivasi (activation-result).
		$(document).on('click', '.btn-cancel-purchase', function () {
			var id = $(this).data('id');
			var mode = $(this).data('cancel-mode') || 'cancel';
			var isDelete = mode === 'delete';
			var title = $(this).data('cancel-title') || (isDelete ? 'Hapus pembelian ini?' : 'Batalkan pembelian ini?');
			var url = baseUrl() + 'sasana/purchase/cancel';

			if (typeof Swal === 'undefined') {
				return;
			}

			Swal.fire({
				title: isDelete ? 'Konfirmasi Hapus' : 'Konfirmasi Pembatalan',
				html: title,
				icon: 'warning',
				showCancelButton: true,
				confirmButtonText: isDelete
					? '<i class="fas fa-trash me-1"></i> Ya, hapus'
					: '<i class="fas fa-ban me-1"></i> Ya, batalkan',
				cancelButtonText: '<i class="fas fa-times me-1"></i> Kembali',
				buttonsStyling: false,
				customClass: {
					confirmButton: 'btn btn-danger px-3 me-2',
					cancelButton: 'btn btn-secondary px-3',
					popup: 'rounded-3 shadow'
				}
			}).then(function (result) {
				if (!result.isConfirmed) {
					return;
				}

				var data = { id: id };
				data[csrfName] = csrfToken();

				$.ajax({
					type: 'POST',
					url: url,
					dataType: 'json',
					data: data,
					success: function (res) {
						notify(res.status === 'ok' ? 'success' : 'error', res.message);
						if (res.status !== 'ok') {
							return;
						}
						if (dataTable) {
							reloadTable();
						} else {
							setTimeout(function () {
								window.location.reload();
							}, 1200);
						}
					},
					error: function () {
						notify('error', 'Terjadi kesalahan saat memproses pembelian');
					}
				});
			});
		});
	}

	/* ------------------------------------------------------------------
	 * Form pembelian — ringkasan paket
	 * ------------------------------------------------------------------ */
	function bindPackageSummary() {
		if (!$('#package_id').length || typeof sasanaPackageData === 'undefined') {
			return;
		}

		// Customer pasangan hanya relevan untuk paket duo: tampilkan + wajibkan
		// isiannya saat paket duo dipilih, kosongkan saat pindah ke paket biasa.
		function togglePartner(isDuo) {
			$('#row-partner').toggle(isDuo);
			$('#partner_name').prop('required', isDuo);
			if (!isDuo) {
				$('#partner_name').val('');
				$('#partner_customer_id_hidden').val('');
			}
		}

		$('#package_id').on('change', function () {
			var data = sasanaPackageData[$(this).val()];

			if (!data) {
				$('#package-summary').text('Pilih paket untuk melihat ringkasan.');
				togglePartner(false);
				return;
			}

			$('#price_paid').val(data.price);

			var quotaText =
				data.type === 'quota' ? data.quota + 'x kunjungan' : 'Unlimited';

			togglePartner(!!data.is_duo);

			$('#package-summary').html(
				'<strong>' + quotaText + '</strong> — masa berlaku <strong>' +
				data.duration + ' hari</strong>' +
				' — harga <strong>' + money(data.price) + '</strong>' +
				(data.is_duo ? ' — <strong>Paket Duo</strong> (2 customer, kuota bersama)' : '')
			);
		});

		// Setelah validasi gagal, paket yang sudah terpilih dirender ulang server:
		// pastikan baris pasangan tampil tanpa menimpa nominal yang sudah diisi.
		var initial = sasanaPackageData[$('#package_id').val()];
		if (initial && initial.is_duo) {
			$('#row-partner').show();
			$('#partner_name').prop('required', true);
		}
	}

	/* ------------------------------------------------------------------
	 * Typeahead customer
	 * ------------------------------------------------------------------ */
	function initCustomerTypeahead(opt) {
		var $input = $(opt.input);

		if (!$input.length || !opt.url) {
			return;
		}

		$input
			.typeahead(
				{
					hint: true,
					highlight: true,
					minLength: 1
				},
				{
					name: opt.name || 'customers',
					display: function (item) {
						return item.name + (item.phone ? ' (' + item.phone + ')' : '');
					},
					limit: 15,
					async: true,
					templates: {
						empty: '<div class="tt-empty">Data Customer Tidak Ditemukan!</div>',
						suggestion: function (item) {
							var phone = item.phone
								? ' <small class="text-muted">(' + item.phone + ')</small>'
								: '';
							var membership = item.membership
								? ' <span class="badge bg-success ms-1">' +
									item.membership.package_name +
									'</span>'
								: '';
							return (
								'<div><strong>' + item.name + '</strong>' + phone + membership + '</div>'
							);
						}
					},
					source: function (query, processSync, processAsync) {
						var callback =
							typeof processAsync === 'function' ? processAsync : processSync;
						var data = { max_rows: 15, q: query };
						data[csrfName] = csrfToken();

						return $.ajax({
							url: opt.url,
							dataType: 'json',
							type: 'POST',
							data: data,
							success: function (res) {
								callback(res || []);
							},
							error: function () {
								callback([]);
							}
						});
					}
				}
			)
			.on(
				'typeahead:select typeahead:selected typeahead:autocomplete',
				function (e, datum) {
					$(opt.hidden).val(datum.id);
				}
			)
			.on('typeahead:asyncrequest', function (e) {
				$(e.target).addClass('sLoading');
			})
			.on('typeahead:asynccancel typeahead:asyncreceive', function (e) {
				$(e.target).removeClass('sLoading');
			});

		// Ketika user mengosongkan input, reset juga hidden field id-nya.
		$input.on('input change', function () {
			if ($(this).val() === '') {
				$(opt.hidden).val('');
			}
		});
	}

	/* ------------------------------------------------------------------
	 * Modal tambah customer
	 *
	 * PWA standalone: tab baru akan melempar user keluar dari app, dan
	 * berpindah halaman menghapus isian pembelian yang sedang diisi. Karena
	 * itu customer baru dibuat lewat AJAX di halaman yang sama.
	 * ------------------------------------------------------------------ */
	function bindCustomerAddModal() {
		var $modal = $('#modal-customer-add');

		if (!$modal.length) {
			return;
		}

		var $form = $('#form-customer-add');
		var $error = $('#customer-add-error');
		var $save = $('#btn-customer-add-save');

		function showError(html) {
			$error.html(html).removeClass('d-none');
		}

		// Modal bisa dibuka berkali-kali dalam satu transaksi — selalu mulai kosong.
		$modal.on('show.bs.modal', function () {
			$form[0].reset();
			$error.addClass('d-none').empty();
		});

		$modal.on('shown.bs.modal', function () {
			$('#new_customer_name').trigger('focus');
		});

		$form.on('submit', function (e) {
			e.preventDefault();
			$error.addClass('d-none').empty();

			var name = $.trim($('#new_customer_name').val());
			var phone = $.trim($('#new_customer_phone').val());

			// Validasi ringan di klien; aturan sebenarnya tetap di server.
			if (!name || !phone) {
				showError('Nama dan nomor telepon wajib diisi.');
				return;
			}

			var data = {
				name: name,
				phone: phone,
				phone_country_code: $.trim($('#new_customer_phone_country_code').val()),
				email: $.trim($('#new_customer_email').val()),
				gender: $.trim($('#new_customer_gender').val()),
				address: $.trim($('#new_customer_address').val())
			};
			data[csrfName] = csrfToken();

			$save.prop('disabled', true);

			$.ajax({
				type: 'POST',
				url:
					typeof sasanaCustomerAddUrl !== 'undefined' && sasanaCustomerAddUrl
						? sasanaCustomerAddUrl
						: baseUrl() + 'sasana/customer/addAjax',
				dataType: 'json',
				data: data,
				success: function (res) {
					if (!res || res.status !== 'ok') {
						var msg = (res && res.message) || 'Gagal menyimpan customer.';
						showError(Array.isArray(msg) ? msg.join('<br>') : msg);
						return;
					}

					var customer = res.customer || {};

					// Format teks disamakan dengan display typeahead ("Nama (0812…)")
					// supaya hasil pilih-dari-daftar dan tambah-baru terlihat sama.
					$('#customer_name').val(
						customer.name +
							(customer.phone ? ' (' + customer.phone + ')' : '')
					);
					$('#customer_id_hidden').val(customer.id || '');

					$modal.modal('hide');
					notify('success', 'Customer ' + customer.name + ' ditambahkan.');
				},
				error: function () {
					showError('Terjadi kesalahan saat menyimpan customer.');
				},
				complete: function () {
					$save.prop('disabled', false);
				}
			});
		});
	}

	$(document).ready(function () {
		initDataTable();
		bindFilterPanel();
		bindPrintBukti();
		bindActivate();
		bindCancelPurchase();
		bindPackageSummary();
		bindCustomerAddModal();

		// Form pembelian (Purchase::add) — customer wajib.
		initCustomerTypeahead({
			input: '#customer_name',
			hidden: '#customer_id_hidden',
			url:
				typeof sasanaCustomerSearchUrl !== 'undefined' && sasanaCustomerSearchUrl
					? sasanaCustomerSearchUrl
					: baseUrl() + 'sasana/customer/typeahead'
		});

		// Customer pasangan untuk paket duo — endpoint pencarian yang sama.
		initCustomerTypeahead({
			input: '#partner_name',
			hidden: '#partner_customer_id_hidden',
			name: 'partner-customers',
			url:
				typeof sasanaCustomerSearchUrl !== 'undefined' && sasanaCustomerSearchUrl
					? sasanaCustomerSearchUrl
					: baseUrl() + 'sasana/customer/typeahead'
		});
	});
})();
