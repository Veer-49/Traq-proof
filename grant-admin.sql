-- Grant Admin Access
-- Run this in Supabase SQL Editor
-- Replace YOUR_USER_ID with your actual user ID from the Authentication tab

-- Method 1: Update specific user to admin
UPDATE public.user_roles 
SET role = 'admin' 
WHERE user_id = 'YOUR_USER_ID';

-- Method 2: If the role doesn't exist for the user, insert it
INSERT INTO public.user_roles (user_id, role)
VALUES ('YOUR_USER_ID', 'admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'admin';

-- Verify the change
SELECT * FROM public.user_roles WHERE user_id = 'YOUR_USER_ID';
