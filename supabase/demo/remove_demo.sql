-- Removes ALL demo companies. Their jobs and posts go with them (cascade). Real data is not touched.
delete from public.companies where is_demo = true;
