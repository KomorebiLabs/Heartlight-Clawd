// One line per story: a need or hobby, a title and ordered catalogue IDs.
// A change of activity should have a cause, even in a short silent scene.
const script = `
餐点 早餐铺开张 chef_arrives cook_egg cook_pancake life_toast_pop
餐点 晚饭自己做 life_carrot_pull cook_veggies stir_soup life_wash_dishes
音乐 戴上耳机 phones_on vibe_headphones vibe_nod
冒险 登陆小行星 astro_float astro_spin astro_planet astro_flag astro_wave
音乐 加演一曲 guitar_chill guitar_rock guitar_solo rock_jump
工作 思路卡住了 desk_typing desk_flail desk_coffee desk_think idea_bulb
休息 午后读书 armchair_arrive read_stack read_glasses read_doze stretch_tall
冒险 星际通勤 walk_out_door stairs_climb teleport space_drop walk_in
游戏 吹个大泡泡 bubble_wand bubble_big emo_awe
休息 茶话会 tea_sip tea_talk emo_giggle
游戏 指尖陀螺 fidget_spinner spinner_head emo_dizzy
音乐 海滩打碟 dj_vinyl dj_deck emo_hyper_bounce
运动 头球练习 soccer_keepy soccer_header sport_goal_kick
冒险 高空作业 hardhat_hide hardhat_wrench girder_walk
夏日 水上野餐 picnic_basket pool_float pool_peek life_watermelon_seeds
夏日 冲浪初体验 shades_drop sandboard surf_wipeout emo_awkward
惊喜 好消息 life_phone_call emo_excited_vibrate emo_joy_burst emo_happy_skip
游戏 冠军诞生 sport_finish_line sport_podium emo_proud_chest emo_victory_dance
游戏 走红毯 emo_smug_shades emo_wink life_selfie emo_thumbs_up
惊喜 痒痒的 emo_mischief emo_ticklish emo_laugh_roll
休息 给自己一个拥抱 emo_lonely emo_self_hug emo_relieved
惊喜 心动信号 sea_valentine_balloon emo_heart_pound emo_lovestruck emo_blow_kiss
休息 做个白日梦 emo_bored_sigh emo_daydream emo_wish_star
休息 深呼吸 emo_furious_stomp emo_boiling emo_calm_down emo_meditate
惊喜 初次见面 emo_shy emo_nihao emo_high_five
休息 一点小委屈 emo_grumpy_pout emo_tantrum emo_puffed_cheeks emo_yawn
惊喜 和好啦 emo_jealous emo_sulk_cloud emo_sad_shuffle emo_comfort
休息 失恋的雨天 emo_heartbreak emo_sob_fountain emo_gloom life_tv_remote
餐点 再来一块 emo_pretty_please life_cookie_jar emo_hiccup
游戏 惊喜盒子 emo_impatient turn_around emo_shock_jump emo_mind_blown
冒险 虚惊一场 sea_fog emo_scared emo_panic_circles emo_nervous_sweat
游戏 失误回放 sport_banana_slip emo_embarrassed emo_cringe emo_facepalm
休息 今天有点累 emo_confused emo_eye_roll emo_mood_swings life_bubble_bath
冬日 着凉了 emo_sneeze cos_doctor_stethoscope life_knit_scarf
运动 再试一次 sport_wall_bonk emo_determined sport_rope_climb emo_jiayou
餐点 深夜觅食 life_fridge_raid life_microwave_wait life_pizza_munch
餐点 快餐挑战 life_burger_stack life_soda_fizz life_donut_toss
夏日 融化的夏天 sea_heatwave life_icecream_melt life_smoothie_blend
餐点 面馆日常 life_dumpling_steam life_noodle_slurp life_boba_straw
餐点 回转寿司 life_sushi_belt life_jelly_wobble
游戏 电影之夜 life_popcorn_catch life_video_game life_dice_roll
餐点 起床吃早餐 life_alarm_snooze life_cereal_pour life_apple_crunch life_lemon_sour
家务 大扫除 life_feather_duster life_sweep_floor life_vacuum life_trash_out
家务 晒衣日 life_washer_watch life_laundry_line life_iron_shirt
家务 窗台小花园 life_window_wipe life_water_plant life_feed_pet
休息 睡前洗漱 life_shower_sing life_hair_dryer life_brush_teeth life_bed_sleep
手作 留住风景 life_photo_polaroid life_paint_easel life_origami_crane
休息 河边钓鱼 life_fishing life_goldfish
音乐 迷你乐团 cos_conductor_baton life_piano life_violin life_drums life_karaoke
手作 写给远方的信 life_post_letter cos_mail_delivery
游戏 益智午后 life_crossword life_jigsaw idea_ding
春日 放风筝 life_yoyo sea_windy life_kite
工作 第一个程序 dev_laptop_front dev_hello_world dev_terminal dev_log_scroll
工作 找到罪魁祸首 code_error dev_bug_hunt dev_bug_squash dev_test_suite code_passed
工作 准备上线 dev_compile_bar dev_cloud_upload dev_deploy_rocket dev_ship_it
工作 合并请求 dev_git_graph dev_git_merge dev_lgtm dev_pr_merged
工作 重写一遍 dev_thinking dev_docs_scroll dev_refactor dev_ctrl_s
工作 氛围编程初体验 dev_ai_chat dev_pair_program dev_rubber_duck
工作 电脑冒烟了 dev_infinite_loop dev_cpu_overheat dev_this_is_fine dev_reboot
工作 抢救蓝屏 dev_keyboard_smash dev_bsod dev_wrench_gear dev_patch_crack
工作 慢速网络 dev_404 dev_wifi_search dev_cable_plug dev_packet_ping
工作 专注一会儿 dev_kanban dev_todo dev_pomodoro dev_inbox_zero
工作 复盘日 dev_contrib_graph dev_slide_chart dev_red_pen
工作 一键生成又撤回 dev_copy_paste dev_task_topple dev_ctrl_z
工作 等待下载 dev_battery dev_hourglass dev_node_modules
手作 像素机械师 dev_matrix dev_robot_arm dev_pixel_editor
工作 只差分号 dev_git_blame dev_step_debug dev_semicolon
游戏 追光标 dev_key_hop dev_cursor_chase dev_drag_drop
工作 深夜备份 dev_dark_mode dev_sudo dev_zip
运动 绿茵场 sport_bicycle_kick sport_goalie_dive sport_pom_poms
运动 篮球场 sport_ball_spin sport_crossover sport_dunk
运动 挥拍日 sport_tennis_serve sport_ping_pong sport_baseball
运动 精准挑战 sport_bowling sport_golf_putt sport_archery
运动 道场训练 sport_punch_bag sport_karate_chop sport_sumo_stomp sport_fencing
运动 力量训练 sport_dumbbell_curl sport_barbell sport_tire_flip
运动 徒手训练 sport_pushups sport_squats sport_pullups
运动 热身操 sport_warmup sport_jumping_jacks sport_jump_rope sport_hula_hoop
运动 慢跑日 sport_treadmill sport_jogging sport_yoga_tree
运动 平衡练习 sport_cycling sport_unicycle sport_kickflip
夏日 跳水训练 sport_diving_board sport_swim_laps sport_kayak sea_dragon_boat
运动 舞蹈教室 sport_splits sport_ballet sport_cartwheel sport_headspin
运动 弹跳力 sport_pogo sport_trampoline sport_parkour
游戏 街头杂耍 sport_roller_skates sport_juggling cos_jester_ball
运动 趣味运动会 sport_tug_of_war sport_limbo sport_sack_race
运动 田径赛 sport_sprint_start sport_hurdles sport_high_jump sport_shot_put
运动 海边特训 sport_rowing_machine sport_frisbee sport_dodgeball
换装 见习巫师 cos_wizard_staff cos_wizard_spell cos_dragon_fire
换装 骑士出征 cos_royal_knighting cos_knight_horse cos_knight_shield cos_sword_slash
冒险 海盗寻宝 cos_explorer_map cos_pirate_spyglass cos_pirate_treasure
换装 忍者特训 cos_ninja_dash cos_ninja_star
换装 超人救场 cos_hero_change cos_hero_fly cos_pilot_banner
换装 城堡舞会 cos_royal_wave cos_princess_twirl cos_puppeteer
冒险 追踪脚印 cos_detective_trail cos_spy_sneak cos_crossing_guard
换装 荒野日落 cos_cowboy_tumbleweed cos_cowboy_lasso cos_lumberjack_chop
冒险 实验室事故 cos_scientist_potion cos_mad_lightning cos_firefighter_hose
手作 纸箱机甲 cos_box_robot cos_robot_beep cos_mech_pilot
换装 森林模仿秀 cos_bunny_hop cos_cat_purr cos_frog_tongue cos_dino_roar
冒险 海上远征 cos_viking_horn cos_sailor_row cos_diver_helmet cos_mermaid_splash cos_lifeguard_ring
换装 魔术时间 cos_magician_cards cos_magician_hat cos_mime_box cos_ringmaster_hoop
冒险 神灯里的选择 cos_miner_lamp cos_genie_lamp cos_angel_flutter cos_devil_fork
冒险 穿越时间 cos_alien_ufo cos_time_travel sea_day_night
春日 田野小课堂 cos_teacher_chalk cos_scarecrow cos_beekeeper sea_easter_hunt
秋日 万圣节准备 sea_pumpkin_carve sea_ghost_sheet sea_trick_treat
秋日 午夜巡游 sea_witch_broom sea_mummy_wrap sea_vampire_cape sea_bats_circle sea_skeleton_dance
冬日 圣诞来信 sea_tree_star sea_reindeer_bells sea_santa_sack sea_gift_unwrap
冬日 炉边故事 sea_gingerbread_chase sea_hot_cocoa sea_fireplace sea_snow_globe
节庆 倒数跨年 sea_countdown sea_fireworks_watch sea_party_popper sea_sparkler_heart
节庆 过大年 sea_fu_upside sea_firecracker sea_lion_dance sea_red_envelope
节庆 赏月夜 sea_mooncake_moon sea_sky_lantern
节庆 生日许愿 sea_birthday_candles life_cake_strawberry
春日 雨过天晴 sea_thunderstorm sea_umbrella_rain sea_puddle_jump sea_rainbow
冬日 第一场雪 sea_snowman_build sea_snow_angel sea_snowball_fight
夏日 海边观星 sea_sandcastle sea_fireflies sea_telescope
秋日 落叶堆 sea_rake_leaves sea_leaf_pile
春日 追着春风 sea_butterfly_chase sea_dandelion
冒险 气象观测 sea_hail sea_tornado
冬日 冰雪运动 sea_ice_skate sea_sledding
工作 开工仪式 code_hello code_thinking code_ultrathink code_plan code_todo
工作 团队协作 code_simple code_subagents code_proceed code_lgtm code_right
工作 上下文告急 code_limit code_compact code_clear
工作 误操作 code_rmrf code_esc code_banned
工作 整理分支 code_clone code_stash code_cherry code_conflict code_forcepush
工作 提交去哪了 code_detached code_notfound code_blame
工作 调试搭档 code_bug code_duck code_works
工作 排查内存 code_loop code_overflow code_leak
工作 周五上线 code_deadline dev_coffee_to_code code_deploy code_overtime
休息 今天辛苦了 code_coffee code_fish code_offwork code_bye code_sleep
`

export const stories = script
  .trim()
  .split('\n')
  .map((line) => {
    const [theme, title, ...actions] = line.split(' ')
    return { theme, title, actions }
  })

// Reactions can be borrowed without taking a step away from the other pet's story.
export const replies = {
  chef_arrives: ['life_wash_dishes', '我洗碗！'],
  cook_pancake: ['life_boba_straw', '饮料我包了。'],
  life_fishing: ['life_goldfish', '看这条！'],
  life_photo_polaroid: ['emo_smug_shades', '拍这里！'],
  emo_sneeze: ['sea_hot_cocoa', '给你热可可。'],
  emo_sob_fountain: ['emo_comfort', '我在呢。'],
  emo_heartbreak: ['emo_self_hug', '抱一下？'],
  emo_panic_circles: ['emo_calm_down', '慢慢来。'],
  emo_lonely: ['emo_high_five', '有我呀。'],
  dev_bug_hunt: ['code_duck', '讲给我听？'],
  dev_bsod: ['dev_wrench_gear', '我来修！'],
  dev_laptop_front: ['dev_pair_program', '一起写吧。'],
  code_conflict: ['dev_git_graph', '两边的改动都留着？'],
  code_leak: ['dev_log_scroll', '我来盯着内存。'],
  code_limit: ['dev_red_pen', '我帮你记重点。'],
  dev_node_modules: ['dev_hourglass', '又装了一大包？'],
  code_passed: ['sea_party_popper', '耶！'],
  guitar_rock: ['life_drums', '跟上节奏！'],
  life_piano: ['life_violin', '合奏吧。'],
  life_karaoke: ['emo_victory_dance', '好听！'],
  sport_goal_kick: ['sport_goalie_dive', '看我的！'],
  sport_dunk: ['sport_pom_poms', '加油！'],
  sport_podium: ['emo_high_five', '冠军！'],
  bubble_big: ['emo_awe', '哇！'],
  sea_fireworks_watch: ['emo_wish_star', '许个愿吧。'],
  life_post_letter: ['cos_mail_delivery', '我去送。'],
  cos_dragon_fire: ['cos_firefighter_hose', '水来啦！'],
  cos_magician_hat: ['cos_bunny_hop', '当当！'],
  read_doze: ['life_bed_sleep', '一起睡会儿。'],
}
