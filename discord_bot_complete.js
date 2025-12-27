const { Client, GatewayIntentBits, EmbedBuilder, PermissionFlagsBits, REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');

// Bot configuration
const TOKEN = 'MTQ1NDMxMTIxNDE1MzcyODI1Ng.G_FrOp.achcinaT-TGI5jM_oYSgl2k_TNC7mwuGH0xeJ0';
const CLIENT_ID = '1454311214153728256';
const WELCOME_CHANNEL_ID = '1454305009931128999';

// Initialize client
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildInvites
    ]
});

// Data storage
const dataPath = path.join(__dirname, 'data.json');
let data = {
    vouches: {},
    invites: {}
};

// Load data
if (fs.existsSync(dataPath)) {
    data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
}

// Save data
function saveData() {
    fs.writeFileSync(dataPath, JSON.stringify(data, null, 2));
}

// Track invites
const invites = new Map();

// Slash commands
const commands = [
    {
        name: 'vouch',
        description: 'Leave a vouch for a product/service',
        options: [
            {
                name: 'user',
                description: 'The user to vouch for',
                type: 6, // USER type
                required: true
            },
            {
                name: 'message',
                description: 'Your vouch message',
                type: 3, // STRING type
                required: true
            },
            {
                name: 'rating',
                description: 'Rating out of 5',
                type: 4, // INTEGER type
                required: true,
                min_value: 1,
                max_value: 5
            }
        ]
    },
    {
        name: 'vouches',
        description: 'Check vouches for a user',
        options: [
            {
                name: 'user',
                description: 'The user to check vouches for',
                type: 6,
                required: false
            }
        ]
    },
    {
        name: 'invites',
        description: 'Check invite count for a user',
        options: [
            {
                name: 'user',
                description: 'The user to check invites for',
                type: 6,
                required: false
            }
        ]
    },
    {
        name: 'setwelcome',
        description: 'Set the welcome channel (Admin only)',
        options: [
            {
                name: 'channel',
                description: 'The channel for welcome messages',
                type: 7, // CHANNEL type
                required: true
            }
        ]
    }
];

// Register slash commands
const rest = new REST({ version: '10' }).setToken(TOKEN);

(async () => {
    try {
        console.log('Started refreshing application (/) commands.');
        await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
        console.log('Successfully reloaded application (/) commands.');
    } catch (error) {
        console.error(error);
    }
})();

// Bot ready event
client.once('ready', async () => {
    console.log(`✅ Bot is online as ${client.user.tag}`);
    
    // Cache invites for all guilds
    for (const guild of client.guilds.cache.values()) {
        const guildInvites = await guild.invites.fetch();
        invites.set(guild.id, new Map(guildInvites.map(invite => [invite.code, invite.uses])));
    }
});

// Member join event (Welcome message & invite tracking)
client.on('guildMemberAdd', async member => {
    // Find who invited
    const newInvites = await member.guild.invites.fetch();
    const oldInvites = invites.get(member.guild.id);
    
    let inviter = null;
    const invite = newInvites.find(inv => oldInvites.get(inv.code) < inv.uses);
    
    if (invite) {
        inviter = await client.users.fetch(invite.inviter.id);
        
        // Update invite count
        if (!data.invites[inviter.id]) data.invites[inviter.id] = 0;
        data.invites[inviter.id]++;
        saveData();
    }
    
    // Update cached invites
    invites.set(member.guild.id, new Map(newInvites.map(inv => [inv.code, inv.uses])));
    
    // Send welcome message
    const welcomeChannel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
    if (welcomeChannel) {
        const welcomeEmbed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle('🎉 Welcome to the Server!')
            .setDescription(`Hey ${member}, welcome to **${member.guild.name}**!\n\nWe're glad to have you here. Make sure to read the rules and have fun!`)
            .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
            .addFields(
                { name: '👤 Member', value: `${member}`, inline: true },
                { name: '📊 Member Count', value: `${member.guild.memberCount}`, inline: true },
                { name: '📅 Account Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true }
            )
            .setFooter({ text: inviter ? `Invited by ${inviter.tag}` : 'Invite unknown' })
            .setTimestamp();
        
        welcomeChannel.send({ embeds: [welcomeEmbed] });
    }
});

// Slash command interactions
client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;
    
    const { commandName, options } = interaction;
    
    try {
        if (commandName === 'vouch') {
            const targetUser = options.getUser('user');
            const message = options.getString('message');
            const rating = options.getInteger('rating');
            
            if (targetUser.id === interaction.user.id) {
                return interaction.reply({ content: '❌ You cannot vouch for yourself!', ephemeral: true });
            }
            
            // Store vouch
            if (!data.vouches[targetUser.id]) data.vouches[targetUser.id] = [];
            
            data.vouches[targetUser.id].push({
                from: interaction.user.id,
                message: message,
                rating: rating,
                timestamp: Date.now()
            });
            saveData();
            
            const vouchEmbed = new EmbedBuilder()
                .setColor('#57F287')
                .setTitle('✅ Vouch Submitted')
                .setDescription(`Successfully vouched for ${targetUser}`)
                .addFields(
                    { name: '⭐ Rating', value: '⭐'.repeat(rating), inline: true },
                    { name: '💬 Message', value: message, inline: false }
                )
                .setFooter({ text: `Vouched by ${interaction.user.tag}` })
                .setTimestamp();
            
            interaction.reply({ embeds: [vouchEmbed] });
        }
        
        else if (commandName === 'vouches') {
            const targetUser = options.getUser('user') || interaction.user;
            const userVouches = data.vouches[targetUser.id] || [];
            
            if (userVouches.length === 0) {
                return interaction.reply({ content: `${targetUser} has no vouches yet.`, ephemeral: true });
            }
            
            const avgRating = (userVouches.reduce((sum, v) => sum + v.rating, 0) / userVouches.length).toFixed(1);
            
            const vouchesEmbed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle(`${targetUser.username}'s Vouches`)
                .setDescription(`**Total Vouches:** ${userVouches.length}\n**Average Rating:** ${'⭐'.repeat(Math.round(avgRating))} (${avgRating}/5)`)
                .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
                .setTimestamp();
            
            // Show last 5 vouches
            userVouches.slice(-5).reverse().forEach((vouch, i) => {
                const user = client.users.cache.get(vouch.from);
                vouchesEmbed.addFields({
                    name: `${'⭐'.repeat(vouch.rating)} - ${user ? user.tag : 'Unknown User'}`,
                    value: `${vouch.message}\n<t:${Math.floor(vouch.timestamp / 1000)}:R>`,
                    inline: false
                });
            });
            
            interaction.reply({ embeds: [vouchesEmbed] });
        }
        
        else if (commandName === 'invites') {
            const targetUser = options.getUser('user') || interaction.user;
            const inviteCount = data.invites[targetUser.id] || 0;
            
            const inviteEmbed = new EmbedBuilder()
                .setColor('#FEE75C')
                .setTitle('📨 Invite Statistics')
                .setDescription(`${targetUser} has invited **${inviteCount}** member${inviteCount !== 1 ? 's' : ''} to the server!`)
                .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
                .setTimestamp();
            
            interaction.reply({ embeds: [inviteEmbed] });
        }
        
        else if (commandName === 'setwelcome') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({ content: '❌ You need Administrator permission to use this command!', ephemeral: true });
            }
            
            const channel = options.getChannel('channel');
            
            interaction.reply({ content: `✅ Welcome channel set to ${channel}. Update the WELCOME_CHANNEL_ID in the code to make it permanent.`, ephemeral: true });
        }
    } catch (error) {
        console.error(error);
        interaction.reply({ content: '❌ An error occurred while executing the command.', ephemeral: true });
    }
});

// Login
client.login(TOKEN);