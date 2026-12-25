-- Unggah foto blog: izinkan admin berizin blog.manage (sebelumnya hanya Pemilik). Sudah diterapkan di infobarengan.
alter policy blog_img_admin_ins on storage.objects with check (bucket_id='blog-images' and public.has_perm('blog.manage') and public.admin_gate());
alter policy blog_img_admin_sel on storage.objects using (bucket_id='blog-images' and public.has_perm('blog.manage') and public.admin_gate());
