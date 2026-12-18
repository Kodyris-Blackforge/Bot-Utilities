/**
 * Advanced Command Builder
 */
// ----------------- IMPORTS & INITIALIZATION ------------------
import {
    SlashCommandBuilder,
    ApplicationIntegrationType,
    InteractionContextType
} from 'discord.js';

// ACB Export
// New code, INDEV
/*
export function CreateCommand(data) {
    if (!data.name) throw new Error(`[ACB] Command cannot be registered empty named. (FATAL)`)
    if (data.options && data.subcommands && data.subcommands.length > 0) {
        throw new Error(`[ACB] Command \`${data.name}\` cannot be both top-level options/subcommands. (FATAL)`)
    }
}
*/





// Old code

const integrationTypeMap = {
    "ApplicationIntegrationType.GuildInstall": ApplicationIntegrationType.GuildInstall,
    "ApplicationIntegrationType.UserInstall": ApplicationIntegrationType.UserInstall,
    GuildInstall: ApplicationIntegrationType.GuildInstall,
    UserInstall: ApplicationIntegrationType.UserInstall
};

const contextTypeMap = {
    "Context.Guild": InteractionContextType.Guild
    "Context.BotDM": InteractionContextType.BotDM
    "Context.PrivateChannel": InteractionContextType.PrivateChannel
    Guild: InteractionContextType.Guild
    BotDM: InteractionContextType.BotDM
    PrivateChannel: InteractionContextType.PrivateChannel
}

export function createCommand(data) {
    if (data.options && data.subcommands && data.subcommands.length > 0) {
        throw new Error(`Command "${data.name}" cannot have both top-level options and subcommands.`);
    }
    const rawIntegrationTypes = data.integration_types
        ?? data.integrationTypes
        ?? [ApplicationIntegrationType.GuildInstall];

    const integrationTypes = rawIntegrationTypes.map(val =>
        typeof val === "string" ? (integrationTypeMap[val] ?? val) : val
    );

    const rawContexts= data.contexts
        ?? [InteractionContextType.Guild];

    const contexts = rawIntegrationTypes.map(val =>
        typeof val === "string" ? (contextTypeMap[val] ?? val) : val
    );

    const builder = new SlashCommandBuilder()
        .setName(data.name)
        .setDescription(data.description || ".")
        .setIntegrationTypes(...integrationTypes)
        .setContexts(...contexts);

    const getBasics = (opt, label) => {
        if (!opt.description) {
            console.warn(`[ACB] Missing \`description\` value for '${opt.name}'. Defaulting to \`.\`.  (NON-FATAL)`)
        }
        if (!opt.required) {
            console.warn(`[ACB] Missing \`required\` value for '${opt.name}'. Defaulting to \`false\`. (NON-FATAL)`)
        }
    };

    // Helper for adding options to either a command or a subcommand
    const addOptions = (target, options) => {
        const methodMap = {
            string: 'addStringOption',
            user: 'addUserOption',
            integer: 'addIntegerOption',
            boolean: 'addBooleanOption',
            channel: 'addChannelOption',
            role: 'addRoleOption',
            attachment: 'addAttachmentOption'
        };
        options?.forEach((opt, ind, _) => {
            const method = methodMap[opt.type];
            if (!method) throw new Error(`[ACB] Bad option type for OptionID: '${ind}'. (FATAL)`);
            target[method](optionBuilder => {
                if (!opt.name) {
                    throw new Error(`Missing name for OptionID: '${ind}'. (FATAL)`);
                }
                getBasics(opt.name)
                optionBuilder
                    .setName(opt.name)
                    .setDescription(opt.description||".")
                    .setRequired(opt.required||false);
                if (opt.choices && typeof optionBuilder.addChoices === 'function') {
                    optionBuilder.addChoices(...opt.choices)
                }
                return optionBuilder
            })
        });
    };

    // Global Command Options
    addOptions(builder, data.options);

    // Subcommands
    data.subcommands?.forEach(sub => {
        builder.addSubcommand(s => {
            if (!sub.name) {

            }
            s.setName(sub.name).setDescription(sub.description||".");
            addOptions(s, sub.options); // Recursively add options to the subcommand
            return s;
        });
    });

    return builder.toJSON();
}
