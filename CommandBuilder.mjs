/**
 * Advanced Command Builder
 */
// ----------------- IMPORTS & INITIALIZATION ------------------
import {
    SlashCommandBuilder,
} from 'discord.js';

export function createCommand(data) {
    if (data.options && data.subcommands && data.subcommands.length > 0) {
        throw new Error(`Command "${data.name}" cannot have both top-level options and subcommands.`);
    }
    const integrationTypes = data.integration_types
            ?? data.integrationTypes
            ?? [ApplicationIntegrationType.GuildInstall];
    
    const contexts = data.contexts
            ?? [InteractionContextType.Guild];

    const builder = new SlashCommandBuilder()
        .setName(data.name)
        .setDescription(data.description || ".");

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
        options?.forEach(opt => {
            const method = methodMap[opt.type];
            if (!method) return console.warn(`[ACB] Unsupported option: '${opt.type}'`)
            target[method](optionBuilder => {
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
            s.setName(sub.name).setDescription(sub.description||".");
            addOptions(s, sub.options); // Recursively add options to the subcommand
            return s;
        });
    });

    return builder.toJSON();
}
