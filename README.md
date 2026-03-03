<div align="center">
  <h1>KawaLink</h1>
  <p>The best lavalink client for discord.js easy for use, thx fork from sakulink</p>
  <p>ระบบตัวช่วยเล่นเพลง ร่วมกับ Lavalink ใช้งานง่าย</p>
  <a href="https://github.com/x2super/kawalink">Documentation »</a>
</div>

## Getting Started

### Install Kawalink

```sh
npm install kawalink
```

```sh
yarn add kawalink
```

```sh
pnpm add kawalink
```

```sh
bun add kawalink
```

## Example Code
```js
const { Manager } = require("kawalink");
const { Client } = require("discord.js");

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildVoiceStates,
    ],
});

client.manager = new Manager({
    nodes: [
        {
            host: "0.0.0.0",
            port: 2333,
            password: "youshallnotpass",
            identifier: "Default",
            secure: false,
            playback: true,
        },
    ],
    send: (guild, payload) => client.guilds.cache.get(guild)?.shard?.send(payload),
    autoPlay: true,
    defaultSearchPlatform: "youtube music",
    shards: client.shard?.count ?? 1,
});

client.manager.on("nodeConnect", node => console.log(`Node ${node.options.identifier} connected.`));

client.run("token")
```

## Need Help?

Join this [discord server](https://discord.gg/drJbwRFEXu) and create new forum on #help for support

## Credits
- Forked by [Sakulink](https://github.com/JirayuSrisawat-Github/sakulink)
- Modify by [Magmastream](https://github.com/Blackfort-Hosting/magmastream)
- Modify by [Erela.JS](https://github.com/MenuDocs/erela.js/)
- Modify by [Moonlink.JS](https://github.com/Ecliptia/moonlink.js)
