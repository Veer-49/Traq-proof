-- Make YOUR current user account an admin
-- Run this in Supabase SQL Editor after signing in to the app

-- Step 1: Get your user ID from the app (check browser console or localStorage)
-- Or run this query to see all users:
SELECT id, email, created_at FROM auth.users;

-- Step 2: Replace YOUR_USER_ID below with your actual user ID
-- Then run this query:

INSERT INTO public.user_roles (user_id, role)
VALUES ('YOUR_USER_ID', 'admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'admin';

-- Step 3: Verify the change
SELECT 
  u.id,
  u.email,
  ur.role,
  ur.created_at
FROM auth.users u
LEFT JOIN public.user_roles ur ON u.id = ur.user_id
WHERE u.id = 'YOUR_USER_ID';
