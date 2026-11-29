import { render, screen } from '@testing-library/react';
import { Async, Badge, Empty, Pager } from './ui.jsx';

test('Async menampilkan spinner, error dengan tombol coba lagi, kondisi kosong, lalu data', () => {
  const { rerender } = render(<Async q={{ loading: true, data: null }}>{() => <p>isi</p>}</Async>);
  expect(screen.getByRole('status')).toBeInTheDocument();
  rerender(<Async q={{ loading: false, data: null, error: 'Gagal memuat', reload: () => {} }}>{() => <p>isi</p>}</Async>);
  expect(screen.getByRole('alert')).toHaveTextContent('Gagal memuat'); expect(screen.getByText('Coba lagi')).toBeInTheDocument();
  rerender(<Async q={{ loading: false, data: [] }} empty={<Empty title="Belum ada data" />}>{() => <p>isi</p>}</Async>);
  expect(screen.getByText('Belum ada data')).toBeInTheDocument();
  rerender(<Async q={{ loading: false, data: [1] }}>{(d) => <p>isi {d.length}</p>}</Async>);
  expect(screen.getByText('isi 1')).toBeInTheDocument();
});
test('Badge status stok memakai ikon + teks, bukan warna saja', () => {
  render(<><Badge kind="HABIS" /><Badge kind="MENIPIS" /><Badge kind="AMAN" /></>);
  expect(screen.getByText('HABIS')).toBeInTheDocument(); expect(screen.getByText('⛔')).toBeInTheDocument(); expect(screen.getByText('⚠️')).toBeInTheDocument();
});
test('Pager menonaktifkan tombol di batas halaman', () => {
  render(<Pager page={1} total={45} size={20} onPage={() => {}} />);
  expect(screen.getByText('1/3')).toBeInTheDocument(); expect(screen.getByText('‹')).toBeDisabled(); expect(screen.getByText('›')).not.toBeDisabled();
});
