module.exports = {
  apps: [{
    name: "live-chat",
    script: "node_modules/tsx/dist/cli.mjs",
    args: "src/bootstrap/production.ts",
    cwd: "C:/Users/Administrator/Desktop/live-chat/live-chat",
    instances: 1,
    autorestart: true,
    max_memory_restart: "1G",
    env: {
      NODE_ENV: "production",
      PORT: "4001",
      SERVER_PORT: "4001"
    }
  }]
};
