import {Client,Partials,REST,Routes} from 'discord.js'
import fsSync from 'fs'
import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'
import {createCommand} from './CommandBuilder.mjs';

function CreatePath(Path) {
    try {
        if (!fsSync.existsSync(Path)) {
            fsSync.mkdirSync(Path, { recursive: true });
            console.log(`[IO] Created directory: ${Path}`);
            return true;
        }
        return false; // Already existed, no action taken
    } catch (err) {
        console.error(`[IO Error] Failed to create path: ${Path}`);
        console.error(err.message);
        throw err;
    }
}

function FindPath(Path) {
    try {
        if (fsSync.existsSync(Path)) {
            return true;
        }
        return false
    } catch (err) {
        console.error(`[IO Error] Exception raised while searching for path: ${Path}`);
        console.error(err);
        return false;
    }
}

export class DBLink {
	#resolveReady;
	constructor(
		mainDir
		,registerCommands=true
		,configName="Configs"
		,intents=[]
		,partials=[]
		,AllowedMentions = {parse:[],repliedUser:false}
	) {
		this.mainDir = mainDir;
		this.configDir = path.join(this.mainDir,configName);
		this.selfCFG = path.join(this.configDir,"DBLinkCFG.json")
		this.whitelist = path.join(this.configDir,"whitelist.pcfg")
		this.whitelistCFG = path.join(this.configDir,"whitelist.json")
		this.intents = intents;
		this.partials = partials;
		this.allowedMentions = AllowedMentions;
		this.TokenPath = path.join(this.configDir,"BotToken.txt");
		this.client = null;
		this.botId = null;
		this.state = null;
		this.rest = null;
		this.registerCommands = registerCommands
		//Whitelist
		this.isWhitelistOnly = false;
		//Waiting Internal Promise
		this.readyPromise = new Promise((resolve) => {
            this.#resolveReady = resolve;
        });
		//Forcer
		this.#EnviromentCheck();
		this.#loader();
	}
	async #TypeCheck(interaction) {
		if (interaction.isChatInputCommand()) {
			return {type:'command',interaction}
		}
		if (interaction.isButton()) {
			return {type:'button',interaction}
		}
		if (interaction.isModalSubmit()) {
			return {type:'modal',interaction}
		}
		return {type: "unknown",interaction}
	}
	async #ReturnFlattened(interaction) {
		let result = {};
		for (const option of optionsArray) {
		    if (option.options) {
		        // It's a subcommand/group, recurse into its options
		        result = { ...result, ...getOptionsFlattened(option.options) };
		    } else {
		        result[option.name] = option.value;
		    }
		}
		return result;
	}
	#print(comp,fail,data) {
		const NF = fail?" F":""
		const FBM = fail?"Failure, Unknown":"Success"
		const FM = (data !== undefined && data !== null) ? data:FBM
		console.log(`[DBLink ${comp}${NF}] ${FM}`)
	}
	#EnviromentCheck() {
		if (!FindPath(this.configDir)) {
			CreatePath(this.configDir)
			this.#print("Env",true,`Cannot find config file, built configfile.  Drop 'BotToken.txt' inside '${this.configDir}' before running again.`)
			process.exit(0)
		}
		if (!fsSync.existsSync(this.TokenPath)) {
			this.#print("Env",true,`Missing 'BotToken.txt'.  Drop 'BotToken.txt' inside '${this.configDir}' before running again.`)
			process.exit(0)
		}
		this.#print("Env",false)
	}
	async #RegisterCommands(fpath) {
		if (!this.registerCommands) {return}
		let cpath = path.join(this.mainDir,`${fpath}.json`)
		if (!fsSync.existsSync(cpath)) {
			fs.writeFile(cpath,JSON.stringify([],null,4),'utf8')
				.then(()=>this.#print("CmdReg",false,`Built a empty '${fpath}.json' template. Commands unchanged.`))
				.catch(()=>{})
			return
		}
		try {
			const rawData = await fs.readFile(cpath,'utf8');
			if (!rawData.trim()) {
				this.#print("CmdReg",false,`'${fpath}.json' is empty.  Skipping Command Registry.`)
				return;
			}
			const Hash = crypto.createHash('sha256').update(rawData).digest('hex')
			let currHash = null
			if (fsSync.existsSync(this.selfCFG)) {
				try {
					const cfgData = JSON.parse(await fs.readFile(this.selfCFG,'utf8'))
					currHash = cfgData.cl_sha256
				} catch (e) {}
			}
			if (currHash === Hash) {
				this.#print("CmdReg",false,"Commands unchanged, skipping registry.")
				return
			}
			const commandsArray = JSON.parse(rawData);
			if (commandsArray.length === 0) {
				this.#print("CmdReg",false,"Empty registry, Commands unchanged, skipping registry.")
				return
			}
			const compiledCommands = commandsArray.map(cmd => createCommand(cmd))
			this.rest.put(Routes.applicationCommands(this.botId),{body:compiledCommands})
				.then(async () => {
					this.#print("CmdReg",false,`Successfully recompiled + deployed ${compiledCommands.length} command(s).`)
					const newcfg = {cl_sha256: Hash}
					await fs.writeFile(this.selfCFG,JSON.stringify(newcfg,null,4),'utf8')
					this.#print("CmdReg",false,`Cached state validation signatures.`)
				})
				.catch((err)=>this.#print("CmdReg",true,`Discord API Validation dropped payload: ${err.message}`))
		} catch (err) {
			this.#print("CmdReg",true,`Compiler error.  Error parsing user data ruleset: ${err.message}`)
		}
	}
	async #whitelistgate() {
		if (!fsSync.existsSync(this.whitelist)) {return}
		let file
		let Created = false
		try {
			file = fsSync.existsSync(this.whitelistCFG)
		} catch (err) {
			this.print("WLManager",true,`File missing: '${this.whitelistCFG}' | Creating...`)
			Created = true
			await fs.writeFile(this.whitelistCFG,JSON.stringify({},null,4),'utf8')
			this.print("WLManager",false,`Created file: '${this.whitelistCFG}'. Not enforcing whitelist.`)
		}
		if (Created) {return}
		let allowedGuildsID = []
		const FileContent = await fs.readFile(this.whitelistCFG,"utf-8")
		allowedGuildsID = FileContent
			.split(/\r?\n/)
			.map(line => line.trim())
			.filter(line => line.length > 0 && !line.startsWith('#')) //Comments
		for (const [guildID,guild] of this.client.guilds.cache) {
			if (!allowedGuildsID.includes(guildID)) {
				try {
					await guild.leave()
				} catch(e) {
					this.#print("WLManager",true,`Failed to leave guild '${guild.name}'. (${e}) `)
				}
				this.#print("WLNManager",false,`Left guild '${guild.name}'`)
			}
		}
	}
	async #loader() {
		let token;
		try {
			token = (await fs.readFile(this.TokenPath,'utf8')).trim()
		} catch (err) {
			this.#print("Login",true,`Cannot find/read BotToken file for path '${this.configDir}'.`)
			process.exit(1)
		}
		this.rest = new REST({ version: '10' }).setToken(token)
		this.client = new Client({
            intents: this.intents,
            partials: this.partials,
            allowedMentions: this.allowedMentions
        });
		try {
			await this.client.login(token)
			this.botId = this.client.user.id
			this.#print("Login",false)
		} catch (err) {
			this.#print("Login",true,`Discord Gateway reject. '${err}'`)
			process.exit(1)
		}
		this.#resolveReady();
		this.#RegisterCommands("cl") //Register `cl` as a baseline.
		this.#whitelistgate()
	}
	async wait() {
		await this.readyPromise
		return this
	}
	get bot() {
		return this.client
	}
	async type(interaction) {
		return await this.#TypeCheck(interaction);
	}
	get dumpOptions() {
		return this.#ReturnFlattened
	}
	get botid() {
		return this.botId
	}
}
