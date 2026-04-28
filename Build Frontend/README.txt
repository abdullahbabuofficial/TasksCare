Split production outputs (same SPA today; separate folders for deploy targets).

  npm run build:admin   -> Admin/
  npm run build:public  -> Public/

Contents of Admin/ and Public/ are gitignored (build locally or in CI).

Cloudflare: npx wrangler login → npm run cf:pages:verify → cf:pages:bootstrap → cf:pages:deploy
Projects: taskscare-web (taskscare.com), taskscare-admin (admin.taskscare.com). See README.
