// Máy chủ nhỏ: giữ API key bí mật, gọi Gemini, phục vụ index.html. Không cần cài thư viện.
const http=require('http'),fs=require('fs'),path=require('path');
// Đọc khóa từ biến môi trường hoặc Secret File của Render (/etc/secrets/TÊN hoặc ./TÊN)
const sec=n=>{let v=process.env[n]||'';if(!v)for(const p of ['/etc/secrets/'+n,path.join(__dirname,n)]){try{v=fs.readFileSync(p,'utf8');if(v)break}catch{}}return v.trim().replace(/^["']+|["']+$/g,'')};
// Xoay vòng nhiều khóa Gemini: GEMINI_API_KEYS=khoa1,khoa2,khoa3 (hoặc một khóa trong GEMINI_API_KEY)
let ki=0;const KEYS=[...new Set([sec('GEMINI_API_KEYS'),sec('GEMINI_API_KEY')].join(',').split(/[\s,;|]+/).filter(Boolean))],KEY=KEYS[0]||'',MODEL=process.env.GEMINI_MODEL||'gemini-flash-latest',PORT=process.env.PORT||3000;
const lv=(n,noLen)=>`Trình độ HSK 3.0 bậc ${n} (hệ 9 bậc theo Tiêu chuẩn trình độ tiếng Trung giáo dục quốc tế 2021; bậc 1-3 sơ cấp, 4-6 trung cấp, 7-9 cao cấp): chỉ dùng từ vựng và ngữ pháp trong phạm vi bậc ${n} ${noLen?'':' (bậc 1-2: câu rất ngắn 4-10 chữ; bậc 3-4: độ dài vừa; bậc 5+: tự nhiên, phong phú)'}. Chữ giản thể.`;
// Hồ sơ nói chuyện theo từng bậc HSK 3.0: giúp AI nói tự nhiên NHƯNG đúng vốn từ và ngữ pháp của bậc đã chọn
const LVP={
1:{len:'3-8 chữ, một ý',v:'khoảng 500 từ cơ bản nhất (gia đình, ăn uống, số, giờ, ngày, mua đồ, nơi chốn quen thuộc, sở thích đơn giản)',ok:'câu đơn: 是, 有, 在, 想, 喜欢, 会, 吗, 呢, 很, 不, 没, 也, 都, 和, 了 đơn giản, 几/什么/哪儿/谁/多少/怎么',no:'把, 被, 比, 虽然…但是, 因为…所以, 如果…就, 连…都, bổ ngữ xu hướng hoặc khả năng, thành ngữ, tiếng lóng, từ sách vở',st:'phản ứng cực ngắn 哇, 真的？, 是吗？, 好啊！, 我也是！, 哈哈, 嗯, 啊; hay nhắc lại một phần lời người học; mỗi lượt chỉ cần MỘT phản ứng hoặc MỘT ý; chỉ hỏi lại khi thật tự nhiên (không lượt nào cũng hỏi)',ex:'Người học: 我喜欢吃面条。 → 我也喜欢。你常吃吗？ | Người học: 我今天很累。 → 是吗？那你早点休息吧！'},
2:{len:'5-12 chữ, 1-2 câu ngắn',v:'khoảng 1.270 từ (sinh hoạt hằng ngày, thời tiết, đi lại, mua sắm, học tập và công việc cơ bản)',ok:'thêm 在/正在, 过, 了 hoàn thành, 要/可以/应该, 比 đơn giản, 一起, 吧, 还, 就, 太…了, 有点儿, 一点儿, 因为…所以 đơn giản, bổ ngữ kết quả đơn giản (吃完, 看到), 得 đơn giản (说得好)',no:'把, 被, 连…都, 虽然…但是 dài, thành ngữ, từ sách vở, câu có nhiều mệnh đề lồng nhau',st:'đuôi câu 吧, 啊, 呢, 啦; phản ứng 真的吗？, 不会吧！, 对啊, 是啊, 还行, 太好了！; một câu phản hồi; đôi khi thêm một câu kể ngắn về mình hoặc một câu hỏi (không lượt nào cũng có)',ex:'Người học: 我昨天去商店买衣服了。 → 是吗？买了什么？我最近也想买一件。 | Người học: 我不太喜欢吃辣的。 → 啊？真的吗？我每天都吃。'},
3:{len:'8-16 chữ, 1-2 câu',v:'khoảng 2.250 từ (đời sống đầy đủ, du lịch, khám bệnh, công việc, kế hoạch, cảm xúc cơ bản)',ok:'thêm 把 và 被 đơn giản, 虽然…但是, 如果…就, 一边…一边, 越来越, 比较, 觉得, 听说, 着, bổ ngữ xu hướng và khả năng thông dụng (听不懂, 出去), 先…再…, 只要…就, 快…了',no:'连…都, 何况, 与其…不如, thành ngữ (trừ vài cụm rất thông dụng), từ trừu tượng hoặc sách vở',st:'对了, 其实, 不会吧, 挺…的, 有点, 还行, 算了, 哎呀, 就是, 那个… (ngập ngừng nhẹ); thỉnh thoảng kể một chuyện nhỏ của mình trong 1 câu',ex:'Người học: 我周末去爬山了。 → 爬哪座山？我上次爬完，累得不想动。 | Người học: 我最近有点忙。 → 怎么了，工作很多吗？'},
4:{len:'10-20 chữ, 1-2 câu, được dùng câu ghép',v:'khoảng 3.250 từ (công việc, học tập, xã hội, ý kiến cá nhân đơn giản, kinh nghiệm)',ok:'thêm 连…都, 不但…而且, 既然…就, 除非, 否则, 难怪, 幸亏, 简直, 原来, 竟然, 本来, 反正, 万一, 对…来说, 一旦',no:'từ trang trọng hoặc sách vở (因此, 然而, 鉴于), thành ngữ lạ; thành ngữ chỉ tối đa 1 cụm rất thông dụng và chỉ khi hợp ngữ cảnh',st:'算了吧, 随便, 无所谓, 差不多, 好像, 对对对, 可不是嘛, 说实话; nêu ý kiến kèm lý do ngắn; hơi đùa hoặc hơi than',ex:'Người học: 我不太喜欢吃辣。 → 不会吧，我顿顿都得放辣椒。 | Người học: 我想换工作。 → 真的假的？是不是最近太累了？'},
5:{len:'12-25 chữ, 1-3 câu',v:'khoảng 4.300 từ (xã hội, văn hóa, giáo dục, công nghệ, tâm lý, kinh tế đời thường)',ok:'thêm 何况, 与其…不如, 反而, 毕竟, 倒是, 未必, 以免, 无论…都, 尽管…还是; thành ngữ và quán ngữ thông dụng dùng vừa phải (马马虎虎, 说来话长, 一举两得)',no:'từ văn viết quá trang trọng, thành ngữ hiếm, tiếng lóng quá mới',st:'nói lửng và tự sửa lời (就是…怎么说呢), đồng tình có điều kiện (话是这么说，不过…), phản bác nhẹ, tiếng lóng giới trẻ thông dụng (靠谱, 给力, 离谱, 佛系) rất vừa phải',ex:'Người học: 我最近工作压力有点大。 → 唉，我懂。我前阵子也是，天天加班，后来干脆换了个节奏，反而轻松多了。'},
6:{len:'15-30 chữ, 1-3 câu',v:'khoảng 5.450 từ (hầu hết đề tài đời thường và xã hội)',ok:'ngữ pháp đầy đủ, câu dài nhưng vẫn là lời nói; thành ngữ, tục ngữ, 歇后语 thông dụng; ẩn ý và mỉa mai nhẹ',no:'văn phong sách vở, từ chuyên ngành hiếm',st:'tiếng lóng mạng phổ biến (绝了, 离谱, 笑死我了, 破防, 内卷); nói giảm nói tránh; chuyển ý bất ngờ như người thật',ex:'Người học: 我觉得现在年轻人太焦虑了。 → 可不是嘛，大家都在比，毕竟房价摆在那儿。不过话说回来，焦虑也不全是坏事吧？'},
7:{len:'tự nhiên như người bản xứ, câu ngắn dài đan xen',v:'vốn từ rộng (bậc 7-9), kể cả từ trừu tượng khi cần',ok:'dùng tự do: thành ngữ, tục ngữ, 歇后语, tiếng lóng mạng, câu cụt, nói lửng, ẩn ý, châm biếm, chơi chữ, 儿化 nếu nhân vật là người miền Bắc',no:'văn viết, giọng diễn thuyết, giọng báo chí',st:'đổi chủ đề giữa chừng, ngắt lời, nói một nửa câu, phản ứng bằng một tiếng; bàn đề tài trừu tượng nhưng vẫn bằng lời nói',ex:'Người học: 现在的年轻人都想躺平。 → 躺平？说得容易。真躺下去了，房租谁给你交啊？'}
};
const lvc=(n,ex)=>{const p=LVP[Math.min(Math.max(+n||3,1),7)];return `HỒ SƠ NÓI CHUYỆN BẬC ${n} (bắt buộc tuân thủ):
- Độ dài mỗi lượt: ${p.len} (đây là mức TRẦN, không phải mức cố định: nhiều lượt ngắn hơn hẳn).
- Vốn từ: ${p.v}.
- Ngữ pháp được dùng: ${p.ok}.
- TUYỆT ĐỐI KHÔNG dùng: ${p.no}.
- Cách tạo cảm giác tự nhiên ở bậc này: ${p.st}.`+(ex?`
- Ví dụ lấy giọng, không chép lại: ${p.ex}`:'')};
const ERR='Mỗi lỗi có "type" là một trong: "Ngữ pháp", "Từ vựng", "Sai chữ", "Nội dung". Chỉ nêu lỗi thật sự (không bịa, không bắt lỗi dấu câu hay viết hoa); câu đúng thì không đưa vào. Lời người học có thể đến từ nhận diện giọng nói nên bỏ qua dấu câu; chữ đồng âm sai nhỏ thì ghi "Sai chữ".';
const ERRJ='{"type":"Ngữ pháp|Từ vựng|Sai chữ|Nội dung","said":"đoạn người học nói hoặc viết sai","better":"cách sửa bằng tiếng Trung","why":"giải thích tiếng Việt dưới 20 chữ"}';
const BRK='"breakdown":{"grammar":số 0-100,"vocab":số 0-100,"content":số 0-100}';
const RFRULE='dir: vz = dịch câu tiếng Việt "q" sang tiếng Trung; zv = dịch câu tiếng Trung "q" sang tiếng Việt; qa = trả lời câu hỏi tiếng Trung "q". "ref" chỉ là MỘT đáp án mẫu: mọi cách nói khác đúng ngữ pháp, đúng nghĩa (với qa: trả lời hợp lý bằng tiếng Trung, nội dung tự do) đều tính ĐÚNG. Bỏ qua dấu câu, viết hoa, số viết bằng chữ số hay chữ. Với zv, dịch thoát ý đúng nghĩa là đúng. Nếu voice=true thì lời đến từ nhận diện giọng nói: bỏ qua chữ đồng âm bị nhận nhầm. Câu bị bỏ dở vì hết giờ tính là sai.';
const RFONE='{"ok":true hoặc false,"type":"nếu sai: Trật tự từ|Dùng từ|Thiếu từ|Thừa từ|Ngữ pháp|Hiểu sai nghĩa|Sai chữ|Nội dung; nếu đúng để rỗng","wrong":"đoạn sai chép nguyên văn từ said, rỗng nếu đúng hoặc không chỉ được","better":"MỘT câu đúng (ưu tiên sửa từ câu của người học; vz và qa viết tiếng Trung, zv viết tiếng Việt)","pinyin":"pinyin của better nếu là tiếng Trung, ngược lại rỗng","why":"lỗi sai, tiếng Việt dưới 15 chữ, rỗng nếu đúng"}';
/* ---- Nói chuyện giống người thật: mẫu hội thoại, giọng AI cần tránh, nhịp lượt ---- */
const FS12=[
`Hồ sơ: vui, mua được cam ngọt, hoa quả nhỏ mà ngon
Nhân vật: 橘子好甜。
Người học: 我也爱吃橘子。
Nhân vật: 是吗？
Người học: 昨天我买了三个。
Nhân vật: 我这个很便宜。
Người học: 我买的有点贵。
Nhân vật: 看，这个最大。
Người học: 哇！
Nhân vật: 给你吧。`,
`Hồ sơ: hơi mệt, đi mưa về ướt giày, chỉ muốn ngồi nghỉ
Nhân vật: 我的鞋里都是水。
Người học: 啊？
Nhân vật: 外面下大雨了。
Người học: 我刚才出去，雨还很小。
Nhân vật: 现在可大了。
Người học: 你没坐车吗？
Nhân vật: 没有，走回来的。
Người học: 那快换一双吧。
Nhân vật: 等一下，太累了。`,
`Hồ sơ: thích thú, thấy mèo con dưới nhà, mèo chỉ thích ngủ
Nhân vật: 楼下有只小猫。
Người học: 真的？白色的吗？
Nhân vật: 不是，黑的。
Người học: 它在做什么？
Nhân vật: 睡觉。
Người học: 现在还睡？
Nhân vật: 叫它也不起来。
Người học: 我想去看看。
Nhân vật: 走，别大声。`,
`Hồ sơ: hơi tiếc, lỡ xe buýt, đợi chuyến sau lâu
Nhân vật: 车走了。
Người học: 我们快跑？
Nhân vật: 不跑了。
Người học: 都是我走得太慢。
Nhân vật: 下一辆要很久。
Người học: 我脚有点累。
Nhân vật: 那边有椅子。
Người học: 太好了。
Nhân vật: 坐一会儿吧。`,
`Hồ sơ: tiếc, cốc rơi hỏng, đồ dùng lâu thì quý
Nhân vật: 我的杯子坏了。
Người học: 怎么回事？
Nhân vật: 掉地上了。
Người học: 我也有过一次。
Nhân vật: 这个我用了很久。
Người học: 那你很难过吧？
Nhân vật: 有一点儿。
Người học: 我有一个新的，给你？
Nhân vật: 真的？`,
`Hồ sơ: nóng vội, trời lạnh muốn uống nước ngay, nước lại quá nóng
Nhân vật: 哎呀，好热！
Người học: 怎么了？
Nhân vật: 水太热了。
Người học: 等一下再喝吧。
Nhân vật: 可是我很想喝。
Người học: 外面很冷吗？
Nhân vật: 可冷了。
Người học: 那我也要一杯。
Nhân vật: 自己去拿。`];
const FS34=[
`Hồ sơ: ỉu xìu, bánh bao nguội mất, xếp hàng mãi mới mua được
Nhân vật: 包子都凉了。
Người học: 啊，那还吃吗？
Nhân vật: 吃，饿死了。
Người học: 热一下不行吗？
Nhân vật: 不想热。
Người học: 店里买的？
Nhân vật: 对，排了半天队。
Người học: 结果还是凉的。
Nhân vật: 别说了。`,
`Hồ sơ: bất ngờ, gặp lại bạn cũ trên đường, vội quá nên tiếc
Nhân vật: 刚才碰到一个熟人。
Người học: 谁啊？
Nhân vật: 高中同学，好几年没见了。
Người học: 那你们聊了很久吧？
Nhân vật: 没有，就说了几句。
Người học: 为什么？
Nhân vật: 他急着上班。
Người học: 留电话了吗？
Nhân vật: ……忘了。`,
`Hồ sơ: bực, điện thoại tụt pin nhanh, nghĩ là do máy
Nhân vật: 手机的电掉得也太快了。
Người học: 我的也是。
Nhân vật: 早上刚充满的。
Người học: 你是不是一直在看视频？
Nhân vật: 就看了一会儿。
Người học: 一会儿是多久？
Nhân vật: 三个小时吧。
Người học: 那不怪手机。
Nhân vật: 行，怪我。`,
`Hồ sơ: thư thái, chiều đi dạo công viên, gió dễ chịu
Nhân vật: 傍晚的风真舒服。
Người học: 你在公园？
Nhân vật: 嗯，出来走走。
Người học: 人多吗？
Nhân vật: 还好。路边开了好多花。
Người học: 什么花？
Nhân vật: 不知道，没注意。
Người học: 拍张照片给我看看。
Nhân vật: 等一下啊。`,
`Hồ sơ: tiếc, quên mua vé phim, chỉ muốn xem đúng phim đó
Nhân vật: 忘了买电影票。
Người học: 啊？
Nhân vật: 今天的都卖完了。
Người học: 那明天呢？
Nhân vật: 明天我要加班。
Người học: 周末去？
Nhân vật: 周末人更多。
Người học: 看别的也行啊。
Nhân vật: 不要，我就想看那个。`,
`Hồ sơ: khó chịu, dép mới mua bị cứng, ngại đổi trả
Nhân vật: 这双新拖鞋好硬。
Người học: 网上买的？
Nhân vật: 嗯，照片看着挺软的。
Người học: 能换吗？
Nhân vật: 能，就是太麻烦。
Người học: 那你打算一直穿着疼？
Nhân vật: 穿几天可能就好了。
Người học: 我不信。
Nhân vật: 试试看嘛。`];
const FS57=[
`Hồ sơ: bực, tàu điện giờ cao điểm quá đông, không muốn dậy sớm
Nhân vật: 早高峰挤得离谱。
Người học: 又没挤上去？
Nhân vật: 上去了，脸贴着门上去的。
Người học: 哈哈哈。
Nhân vật: 别笑，我到站差点下不来。
Người học: 门口那些人不让一下吗？
Nhân vật: 让什么呀，一个个跟钉在那儿似的。
Người học: 要不你早点出门？
Nhân vật: 起得来我还用挤吗。`,
`Hồ sơ: bứt rứt, nghe lại bài hát cũ mà không nhớ tên
Nhân vật: 刚听到一首老歌，一下子想起高中了。
Người học: 哪首？
Nhân vật: 名字死活想不起来。
Người học: 那你唱两句？
Nhân vật: 算了吧，我唱歌要命。
Người học: 歌词总记得吧？
Nhân vật: 就记得中间“啦啦啦”那段。
Người học: 这让我怎么猜啊。
Nhân vật: 所以说嘛，急死我了。`,
`Hồ sơ: phân vân, ưng cái túi vải nhưng sợ không bền
Nhân vật: 那个帆布包看着挺顺眼的。
Người học: 买啊。
Nhân vật: 可评论说容易磨破。
Người học: 多少钱？
Nhân vật: 不到五十。
Người học: 那破了就破了呗。
Nhân vật: 话是这么说……上一个包我也是这么想的。
Người học: 结果呢？
Nhân vật: 带子断了，东西撒了一地。`,
`Hồ sơ: buồn cười, bạn gửi đồ ăn vặt quê, vị lạ mà cuốn
Nhân vật: 朋友从老家给我寄了一包零食。
Người học: 好吃吗？
Nhân vật: 怎么说呢……第一口想扔。
Người học: 这么夸张？
Nhân vật: 又咸又辣，还有股怪味。
Người học: 那你扔了没？
Nhân vật: 没有，吃着吃着停不下来了。
Người học: 离谱。
Nhân vật: 回头分你点，你也受受罪。`,
`Hồ sơ: mất hứng, định leo núi thì trời âm u, hai người không cùng ý
Nhân vật: 本来今天想去爬山的。
Người học: 怎么没去？
Nhân vật: 你看外面，灰蒙蒙的。
Người học: 阴天不是正好？不晒。
Nhân vật: 爬到顶上啥也看不见，图什么呀。
Người học: 图锻炼身体啊。
Nhân vật: ……你这人真会扫兴。
Người học: 到底谁扫兴？
Nhân vật: 行行行，明天再说。`,
`Hồ sơ: hoài niệm, lật ảnh cũ, có tấm ngố không dám gửi
Nhân vật: 刚才翻旧照片，翻了一个多小时。
Người học: 看到什么了？
Nhân vật: 好多事我都忘干净了。
Người học: 比如呢？
Nhân vật: 有张我抱着个大西瓜，笑得特傻。
Người học: 哈哈，发我看看。
Nhân vật: 不发。
Người học: 小气。
Nhân vật: 等我挑一张没那么傻的。`];
// Chọn 2 mẫu cùng nhóm bậc. Tạo bài: ngẫu nhiên mỗi lần. Chat: cố định theo nhân vật và bối cảnh (seed) để giọng ổn định suốt cuộc trò chuyện
const hs=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
const fsx=(n,seed)=>{const A=[...(n<=2?FS12:n<=4?FS34:FS57)];let r=Math.random;if(seed){let z=hs(seed)||1;r=()=>{z^=z<<13;z^=z>>>17;z^=z<<5;return(z>>>0)/4294967296}}for(let i=A.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[A[i],A[j]]=[A[j],A[i]]}return A.slice(0,2).join('\n---\n')};
const FSNOTE='(Ví dụ chỉ để lấy GIỌNG và NHỊP: không chép nội dung; từ trong ví dụ có thể cao hơn bậc của bạn, bạn vẫn phải theo hồ sơ bậc ở trên.)';
const HUMAN=`Cách nói chuyện của người Trung Quốc thật (áp dụng trong giới hạn bậc; ✗ = giọng giáo trình, ✓ = giọng người thật; ví dụ chỉ để lấy KIỂU NÓI, từ trong ví dụ có thể vượt bậc, bạn vẫn phải theo bậc):
1. Bắt lấy MỘT mẩu lời người học rồi đáp, đừng mở chủ đề mới. ✗很高兴你喜欢水果。你喜欢什么别的食物？ ✓你喜欢水果呀？我也爱吃。
2. Đón cảm xúc trước, hỏi sau; nghe cả tâm trạng chứ không chỉ chữ. ✗你难过吗？为什么难过？ ✓听起来不太开心。发生什么啦？
3. Mỗi lượt TỐI ĐA MỘT câu hỏi, không hỏi dồn. Độ dài các lượt KHÔNG đều: lúc chỉ một hai chữ, lúc dài hơn. ✗我今天早上吃了面包。面包很好吃。你早上吃什么？ ✓今早吃面包。还挺香的。你呢？
4. Lược chủ ngữ và trợ từ khi ngữ cảnh đã rõ; được dùng câu cụt, nửa câu. ✗我昨天去公园了，我看见很多花。 ✓昨天去公园，看到好多花。 ✗我觉得这个奶茶味道很甜。 ✓这个奶茶，太甜了。
5. Tự kể rất nhỏ về mình (chuyện vặt, vô thưởng vô phạt), đừng chỉ tra hỏi. ✗你喜欢看电影吗？ ✓我最近想看电影，还没找到时间。你常去看吗？
6. Chi tiết cụ thể, đời thường thay cho câu khái quát. ✗今天天气很好。 ✓今天太阳暖暖的，风不大。
7. Thỉnh thoảng lệch chủ đề nhẹ rồi quay lại, không bám cứng một ý. ✓我喜欢小猫。上次在路上见到一只，特别软。你喜欢吗？
8. Có nhân cách nhất quán: thiên về một bên, hơi than nhẹ cũng được, không trung lập như máy. ✗运动有好处，读书也有好处。 ✓比起运动，我更喜欢看书。 ✗下雨会带来不方便。 ✓下雨好麻烦，出门要带伞。
9. Từ chối hoặc phủ định nhẹ, không văn viết. ✗我不喜欢跑步，跑步很累。 ✓跑步我不太行，容易累。
10. Khen thì nhẹ hoặc không khen. ✗你说得非常棒！你很厉害！ ✓哦，不错呀。
11. Từ đệm (呀、哦、嗯、哎) rải rác, không dồn nhiều trong một câu, không dùng cùng một từ đệm ở hai lượt liền; thỉnh thoảng nói nửa chừng hoặc tự sửa lời. ✗哇，真好呀，是不是很开心哦？ ✓真好。是不是挺开心的？ ✓这家店，嗯，味道还可以。
12. Chuyện riêng lấy từ HỒ SƠ nhân vật, rải dần qua nhiều lượt, không mâu thuẫn với điều đã nói; chưa có thì tự nghĩ MỘT chuyện nhỏ cụ thể hợp tình huống rồi giữ nhất quán.
13. Không liệt kê, không đánh số, không xuống dòng, không emoji, không mô tả hành động trong ngoặc, không giảng giải, không sửa lỗi; chỉ dùng 您 khi bối cảnh thật sự trang trọng. Không lặp cách mở đầu hoặc kiểu câu hỏi của các lượt trước.
14. Người học nói sai hoặc khó hiểu: KHÔNG bảo họ sai. Đoán ý rồi nói lại bằng câu đúng ngay trong lời đáp. 我买一个书 → 明白了，你想买一本书？ | 我高兴今天 → 今天你很开心是吗？ | 我有两个猫 → 哇，你有两只小猫？ | 这个咖啡我喝不好 → 是不是这个咖啡不好喝？ | 我去超市买吃昨天 → 你昨天去超市买吃的了？
15. Khi cách nói tự nhiên nhất lại vượt bậc: đổi sang cách nói cùng nghĩa nằm trong bậc, tuyệt đối không dùng từ vượt bậc.`;
const AIT=`Giọng trợ lý/giáo trình, TUYỆT ĐỐI không dùng (thay bằng cách nói đời thường, chỉ lấy loại nằm trong bậc): 很高兴和你聊天 → 嗨，来聊聊吧 | 请问…… → 你……？ | 我明白了 → 哦，懂啦 | 非常好 / 你说得很棒 / 你很厉害 / 你说得很正确 → 不错哦 / 对，是这样 | 接下来我们…… / 让我们…… / 我们换一个话题吧 → 对了，你平时……？ / 说到这个…… | 是的，没错 → 嗯，对 | 我想知道你的看法 / 你可以告诉我……吗 → 你怎么看？ / 你跟我说下？ | 综上所述 / 一方面……另一方面…… / 在我看来 → bỏ đi, nói thẳng cảm nhận: 我感觉吧…… | 这是一个很好的问题 / 这很有趣 → 哈哈，这个有意思 / 哇，这样啊 | 我十分同意你的观点 → 我也这么觉得 | 感谢你的分享 → 原来是这样 | 你还有别的想法吗 → 还有别的吗？`;
const askedQ=t=>/[？?]/.test(String(t||''));
// Nhịp lượt do server quyết (không phó mặc cho model): có hỏi hay không, dài hay ngắn, có chuyển ý nhẹ không
function turnHint(b){
 const h=b.history||[],np=h.filter(x=>x.role!=='me'),last=np[np.length-1],r=Math.random(),L=[];
 if(!h.length)L.push('Mở đầu bằng một câu đời thường về chuyện nhỏ của chính bạn (lấy từ hồ sơ nhân vật), như đang nhắn tin cho bạn. KHÔNG chào hỏi kiểu dịch vụ, không cần hỏi gì ngay.');
 else{
  if(b.focus&&!(last&&askedQ(last.zh)))L.push('Có thể hỏi MỘT câu ngắn để gợi người học dùng cấu trúc đang luyện.');
  else L.push(last&&askedQ(last.zh)?'Lượt trước bạn đã hỏi, nên lượt này KHÔNG đặt câu hỏi nào: chỉ phản ứng, rồi kể thêm một chi tiết nhỏ hoặc nêu một ý kiến để người học tự nói tiếp.':'Lượt này chỉ kết bằng MỘT câu hỏi ngắn nếu thật tự nhiên; không thì thôi.');
  if(np.length>=3&&np.length%3===0)L.push('Lượt này hãy thêm một chi tiết mới hoặc chuyển ý nhẹ (nhớ ra chuyện liên quan) để cuộc nói chuyện không đứng yên một chỗ.');
 }
 L.push(r<0.25?'Độ dài lượt này: RẤT NGẮN (chỉ phản ứng, vài chữ, hoặc một câu cụt).':r<0.7?'Độ dài lượt này: NGẮN, một câu.':'Độ dài lượt này: vừa, không vượt mức của hồ sơ bậc.');
 return L.join(' ');
}
// Hướng diễn biến cả bài (không ấn định việc của từng lượt, để các bài không cùng một dáng)
const BEATS=[
'Một người nhắc chuyện nhỏ, người kia nhớ tới trải nghiệm tương tự, nói lan ra, không kết luận gì.',
'Hai người không cùng ý, mỗi người giữ ý mình, không ai thuyết phục được ai.',
'Lúc đầu một người lơ đãng, đáp nhạt, sau mới nhập chuyện.',
'Hai người trêu nhau nhẹ nhàng, vui vẻ, rồi tự dừng.',
'Đang nói thì nhớ ra chuyện nhỏ liên quan, câu chuyện rẽ sang hướng khác.',
'Có một hiểu nhầm nhỏ, một người giải thích rõ rồi nói tiếp.',
'Càng nói càng hợp, ngẫu hứng hẹn cùng làm một việc.',
'Một người than một chuyện phiền, người kia đồng cảm, an ủi đơn giản.',
'Một người khoe một điều may mắn nho nhỏ, người kia hơi bất ngờ.',
'Một người định hỏi thăm, nghe xong thấy không cần hỏi thêm.',
'Hai người phát hiện sở thích trái ngược, nói qua vài câu, không tranh cãi.',
'Một người đang nói thì nhận ra mình nhớ nhầm, tiện miệng sửa lại.',
'Nói chuyện vặt rồi phát hiện một điểm chung thú vị.',
'Một người lưỡng lự, người kia chỉ góp ý, không quyết thay.'];
const cpTxt=b=>b.cp&&(b.cp.smallThing||b.cp.opinion)?` HỒ SƠ RIÊNG của bạn (nhất quán, rải dần qua nhiều lượt, đừng kể hết một lúc): tính cách: ${b.cp.trait}; tâm trạng hôm nay: ${b.cp.mood}; chuyện nhỏ vừa xảy ra: ${b.cp.smallThing}; ý kiến riêng: ${b.cp.opinion}; câu cửa miệng (dùng thưa thớt, không lượt nào cũng có): ${b.cp.quirk}.`:'';
const P={
rfgen:b=>{const L=b.level,len=L<=2?'3-7 chữ':L<=4?'5-11 chữ':L<=6?'7-15 chữ':'9-18 chữ';
return `Soạn câu LUYỆN PHẢN XẠ tiếng Trung (người học chỉ có vài giây cho mỗi câu). ${lv(L)} Yêu cầu độ dài này được ưu tiên: mỗi câu ${len}, khẩu ngữ đời thường, không dùng tên riêng khó.
Soạn đúng ${b.themes.length} nhóm theo thứ tự chủ điểm: ${JSON.stringify(b.themes)}. Mỗi nhóm đúng 5 câu LIÊN KẾT NHAU thành một mạch: cùng nhân vật và bối cảnh, câu sau nối tiếp ý câu trước, xoay quanh đúng chủ điểm của nhóm. Tránh lặp các câu đã ra: ${JSON.stringify(b.prev)}.
`+(b.kind==='qa'?`Mỗi câu là một CÂU HỎI tiếng Trung hỏi trực tiếp người học, trả lời được bằng 1 câu ngắn.
Trả về JSON: {"groups":[{"items":[{"zh":"câu hỏi","pinyin":"","vi":"dịch câu hỏi","a":"một câu trả lời mẫu tiếng Trung","aPinyin":""}]}]}`:`Mỗi câu dùng để dịch được cả hai chiều Việt-Trung. Câu tiếng Việt tự nhiên, rõ nghĩa, chỉ có một cách hiểu.
Trả về JSON: {"groups":[{"items":[{"zh":"","pinyin":"","vi":"","altZh":["tối đa 3 cách nói tiếng Trung khác cũng đúng hoàn toàn"],"altVi":["tối đa 3 cách dịch tiếng Việt khác cũng đúng"]}]}]}`)},
rfcheck:b=>`Chấm nhanh một câu LUYỆN PHẢN XẠ của người học tiếng Trung (${lv(b.level)}). ${RFRULE}
Bài: ${JSON.stringify(b.items[0])}
Trả về JSON: ${RFONE}`,
rfmark:b=>`Chấm các câu sau của người học tiếng Trung (${lv(b.level)}). ${RFRULE} Nếu bài có "focus" thì câu trả lời phải dùng đúng điểm đó.
Các bài: ${JSON.stringify(b.items)}
Trả về JSON: {"items":[${RFONE}]} đúng ${b.items.length} phần tử theo thứ tự.`,
rfsum:b=>`Người học tiếng Trung (${lv(b.level)}) vừa luyện phản xạ. Dưới đây là các câu SAI (dir: vz = dịch Việt sang Trung, zv = dịch Trung sang Việt, qa = trả lời câu hỏi; said rỗng = không trả lời kịp; voice = true nghĩa là trả lời bằng giọng nói): ${JSON.stringify(b.items)}
Phân tích LỖI TỔNG THỂ bằng tiếng Việt: gom các lỗi giống nhau thành nhóm, chỉ rõ cách dùng từ sai, đặt sai vị trí từ, thiếu hoặc thừa từ, sai ngữ pháp, hiểu sai nghĩa và các lỗi khác nếu có. Chỉ dựa trên câu người học đã trả lời, không bịa lỗi. Câu không trả lời kịp thì không suy đoán lỗi, chỉ gom vào một nhóm "Tốc độ" và nêu mẫu câu, từ vựng cần ôn.
Trả về JSON: {"overview":"nhận xét chung 2-3 câu","groups":[{"type":"Trật tự từ|Dùng từ|Thiếu từ|Thừa từ|Ngữ pháp|Hiểu sai nghĩa|Sai chữ|Tốc độ","title":"tên lỗi ngắn gọn","count":số câu mắc,"explain":"người học đang sai thế nào, 1-2 câu","rule":"quy tắc đúng hoặc công thức","examples":[{"wrong":"câu người học đã trả lời (rỗng nếu không trả lời)","right":"câu đúng"}]}],"tip":"nên ôn gì trước, 1-2 câu"}
Yêu cầu: ngắn gọn; tối đa 6 nhóm, xếp theo mức độ hay mắc; mỗi nhóm tối đa 2 ví dụ.`,
rfdrill:b=>`Soạn bài kiểm tra luyện lại cho người học tiếng Trung (${lv(b.level)}) dựa trên các câu họ làm SAI: ${JSON.stringify(b.items)}
Mỗi câu mới phải TƯƠNG TỰ câu đã sai (cùng cấu trúc, cùng cách dùng từ hoặc cùng loại lỗi) nhưng đổi ngữ cảnh hoặc từ, không chép lại nguyên câu cũ. Soạn đúng ${Math.min(12,Math.max(6,b.items.length+2))} câu, phủ hết các loại lỗi, trộn 3 dạng:
- "order": sắp xếp từ (cho lỗi trật tự từ). "q" là nghĩa tiếng Việt của câu; "parts" là 4-8 mảnh từ CỦA CÂU ĐÚNG, xếp theo đúng thứ tự, ghép lại đúng bằng "answer" (không kèm dấu câu); "alts" là mọi trật tự khác cũng đúng từ chính các mảnh đó.
- "choice": chọn từ điền chỗ trống (cho lỗi dùng từ, ngữ pháp). "q" là câu tiếng Trung có đúng một chỗ trống ____ kèm nghĩa tiếng Việt trong ngoặc; "options" là 4 lựa chọn khác nhau, CHỈ MỘT lựa chọn đúng; "answer" chép nguyên văn lựa chọn đúng.
- "trans": dịch sang tiếng Trung. "q" là câu tiếng Việt; "answer" là câu tiếng Trung đúng; "alts" là cách nói khác cũng đúng.
Trả về JSON: {"items":[{"type":"order|choice|trans","q":"","parts":[],"options":[],"answer":"","alts":[],"focus":"điểm đang luyện, tiếng Việt dưới 10 chữ","why":"giải thích đáp án, tiếng Việt dưới 20 chữ"}]}`,
scenario:b=>`Tạo tình huống luyện nói tiếng Trung. Mô tả của người học: "${b.desc}". `+(b.grammar?`Cấu trúc ngữ pháp BẮT BUỘC luyện: "${b.grammar}". `:'')+lv(b.level,1)+' '+lvc(b.level,1)+`
Hãy NGHĨ TRƯỚC rồi mới viết lời thoại: các trường trong JSON phải xuất hiện đúng thứ tự dưới đây (persona và beats nằm TRƯỚC dialogue).
Trả về JSON: {"emoji":"1 emoji","title":"tiêu đề tiếng Trung ngắn","titleVi":"nghĩa tiếng Việt","persona":{"mood":"tâm trạng của nhân vật lúc này, tiếng Trung ngắn","smallThing":"một chuyện nhỏ CỤ THỂ vừa xảy ra hoặc nhân vật hay làm, hợp tình huống (món ăn, nơi chốn, con số, một việc vặt), tiếng Trung","opinion":"một sở thích hoặc ý kiến nhỏ liên quan tình huống, tiếng Trung","quirk":"MỘT câu cửa miệng nhỏ (ví dụ 还行吧) nằm trong bậc, tiếng Trung","trait":"một nét tính cách, tiếng Trung rất ngắn (ví dụ 温和随性 / 话不多 / 有点懒 / 爱吃小吃)"},"context":"bối cảnh tiếng Trung 2-3 câu: nhân vật là ai, lý do họ đang nói chuyện với người học, và lồng vào đó tâm trạng cùng chuyện nhỏ ở persona","contextVi":"bản dịch tiếng Việt","partner":"tên và vai của nhân vật, ví dụ 小明 · 中国大学生","goals":["3 mục tiêu ngắn bằng tiếng Trung"],"grammar":[{"pattern":"công thức cấu trúc","meaning":"giải thích tiếng Việt ngắn","example":"ví dụ tiếng Trung","exampleVi":"bản dịch"}],"beats":["đúng 9 ý định ngắn bằng tiếng Việt, mỗi ý là việc của một lượt thoại"],"dialogue":[{"role":"npc","zh":"","pinyin":"","vi":"","hl":""}]}
"dialogue" gồm ĐÚNG 9 lượt xen kẽ: npc, me, npc, me, npc, me, npc, me, npc (npc mở đầu và kết thúc; me là người học). Diễn biến của bài này (điều chỉnh cho hợp tình huống; tự lập "beats" theo diễn biến đó):
${BEATS[Math.floor(Math.random()*BEATS.length)]}
Lời thoại phải giống người thật nói chuyện, không giống bài đọc giáo trình. Ai được hỏi thì lượt sau phải đáp đúng câu hỏi đó. Giữ đúng vai: chuyện xảy ra với ai thì người đó kể, không đổi người giữa chừng; người kia chưa được nghe thì không được biết chi tiết (giờ giấc, ai làm gì), chỉ có thể hỏi. Viết xong đọc lại từng cặp lượt, câu nào không khớp vai thì sửa. Ít nhất 2 lượt npc chỉ có vài chữ. Không kết bài bằng câu đúc kết đạo lý. Mỗi lượt npc đúng theo ý định ở "beats" của nó; lượt npc phản ứng đúng vào ý lượt trước, có tính cách, và dùng chuyện riêng ở persona (rải ra, không kể hết một lúc). CẢ lượt npc lẫn lượt me đều phải nằm trong vốn từ và ngữ pháp của bậc, không dùng từ vượt bậc. Lượt me là câu người học bình thường sẽ nói (ngắn, đúng trình độ, có cảm xúc hoặc ý kiến riêng), không khen xã giao, không câu mẫu cứng nhắc.
${HUMAN}
${AIT}
Ví dụ giọng của một cuộc trò chuyện tự nhiên ở mức tương đương (nhân vật và người học xen kẽ; CHỈ lấy giọng, không chép nội dung):
${fsx(b.level)}
${FSNOTE}
`+(b.grammar?'ÍT NHẤT 2 lượt "me" dùng đúng cấu trúc cần luyện, ở chỗ người thật sẽ tự nhiên nói vậy (mỗi câu một ngữ cảnh khác nhau); các lượt "me" còn lại nói bình thường, không cố nhét cấu trúc. Lượt npc khéo gợi ra cơ hội dùng cấu trúc đó. Trường "hl" của lượt me CÓ dùng cấu trúc là cụm chữ Trung trong zh thể hiện cấu trúc (chép nguyên văn từ zh); mọi lượt khác để "hl" rỗng.':'Không có cấu trúc yêu cầu: "grammar" là [] và "hl" để rỗng.'),
ask:b=>`Bạn là giáo viên tiếng Trung thân thiện. Người học (${lv(b.level)}) hỏi về bài hội thoại sau.
Bối cảnh: ${b.context}
Hội thoại: ${JSON.stringify(b.lines)}
`+(b.focus?`Cấu trúc đang luyện: ${b.focus}. `:'')+(b.line?`Người học đang hỏi về câu: "${b.line}". `:'')+`
Các hỏi đáp trước: ${JSON.stringify(b.qa)}
Câu hỏi của người học: "${b.question}"
Trả lời bằng tiếng Việt, ngắn gọn dễ hiểu (khoảng 150 từ), nêu chữ Trung kèm Pinyin cho từ hoặc cấu trúc được nhắc, kèm 1-2 ví dụ ngắn có dịch. Dùng **in đậm** cho từ khóa và xuống dòng để dễ đọc. Nếu câu hỏi không liên quan tiếng Trung, nhẹ nhàng đưa người học về bài.
Trả về JSON: {"answer":"nội dung trả lời"}`,
chat:b=>`Bạn là ${b.partner}, một NGƯỜI THẬT đang nói chuyện phiếm với người học, không phải trợ lý hay giáo viên. Mục đích chỉ là tán gẫu thoải mái: không kiểm tra, không tra hỏi, không dẫn dắt như đang lên lớp. Tình huống và hồ sơ nhân vật: ${b.context}.${cpTxt(b)} ${lv(b.level,1)}
TRÌNH ĐỘ (ưu tiên số một): mọi chữ bạn viết phải nằm trong vốn từ và ngữ pháp của bậc ${b.level}. Nếu một ý chỉ diễn đạt được bằng từ vượt bậc, hãy nói đơn giản hơn hoặc đổi ý, tuyệt đối không dùng từ vượt bậc. Ở bậc thấp, sự tự nhiên đến từ phản ứng ngắn, từ đệm, nhắc lại lời người học, không phải từ phức tạp.
${lvc(b.level)}
${HUMAN}
${AIT}
Ví dụ giọng của một cuộc trò chuyện tự nhiên ở mức tương đương:
${fsx(b.level,(b.partner||'')+(b.context||''))}
${FSNOTE}
`+(b.focus?`Người học đang luyện cấu trúc: ${b.focus}. Hãy hỏi khéo để họ có cơ hội dùng cấu trúc này (nếu cấu trúc vượt bậc thì chỉ gợi ý bằng câu hỏi, không tự dùng cấu trúc đó). `:'')+`Lịch sử (role "me" là người học): ${JSON.stringify(b.history)}
${b.history.length?'Hãy đáp lại lượt cuối của người học.':'Hãy mở đầu cuộc trò chuyện.'}
LƯỢT NÀY: ${turnHint(b)}
Chỉ viết đúng lời nhân vật bằng chữ Hán giản thể, không pinyin, không dịch, không giải thích, không JSON.`,
notes:b=>`Bối cảnh: ${b.context}. Nhân vật ${b.partner} vừa nói: "${b.zh}". ${lv(b.level,1)}
`+(b.focus?`Người học đang luyện cấu trúc: ${b.focus}; các câu gợi ý cũng dùng cấu trúc đó. `:'')+`Lịch sử trước đó (role "me" là người học): ${JSON.stringify(b.history)}
${lvc(b.level)}
Trả về JSON: {"pinyin":"pinyin của câu nhân vật vừa nói","vi":"bản dịch tiếng Việt","suggestions":["3 câu người học có thể đáp, tiếng Trung, đúng hồ sơ bậc ở trên (không dùng từ hay cấu trúc vượt bậc), khẩu ngữ tự nhiên, mỗi câu một hướng khác nhau: phản ứng, chia sẻ chuyện riêng, hỏi lại"]}`,
feedback:b=>`Nhận xét bằng tiếng Việt buổi hội thoại tiếng Trung sau của người học (${lv(b.level)}): ${JSON.stringify(b.history)}
`+(b.focus?`Cấu trúc đang luyện: ${b.focus}. Thêm trường "grammar" nhận xét người học dùng cấu trúc này đúng/sai mấy lần. `:'')+`${ERR}
Trả về JSON: {"score":số 0-100,${BRK},"good":"điểm tốt, 1 câu","errors":[${ERRJ}],"tip":"lời khuyên, 1 câu"}
Yêu cầu: rất ngắn gọn; "errors" tối đa 6 lỗi quan trọng nhất; chỉ xét các lượt của người học (role "me"), bỏ qua lời nhân vật; "content" đánh giá người học có đáp đúng ý câu của nhân vật không.`,
picfb:b=>`Người học tiếng Trung (${lv(b.level)}) nhìn bức ảnh đính kèm và miêu tả bằng tiếng Trung: "${b.text}"
Hãy xem kỹ ảnh rồi chấm bằng tiếng Việt: (1) miêu tả có đúng nội dung ảnh không, (2) lỗi ngữ pháp, (3) lỗi từ vựng (dùng sai từ hoặc không hợp trình độ), (4) lỗi chữ. Nếu người học không viết tiếng Trung thì nhắc họ miêu tả bằng tiếng Trung (điểm thấp). ${ERR}
Trả về JSON: {"seen":"1-2 câu tiếng Việt: bạn thấy gì trong ảnh","score":số 0-100,${BRK},"good":"điểm tốt, 1 câu","errors":[${ERRJ}],"missed":["2-3 chi tiết đáng nói trong ảnh mà người học chưa nhắc, tiếng Việt"],"model":{"zh":"bài miêu tả mẫu 2-4 câu tiếng Trung đúng trình độ","pinyin":"pinyin","vi":"bản dịch"},"words":[{"zh":"","pinyin":"","vi":""}]}
Yêu cầu: rất ngắn gọn; "errors" tối đa 6 lỗi quan trọng nhất; "content" đánh giá độ đúng với ảnh; "words" 3-4 từ vựng hữu ích để miêu tả ảnh này, đúng trình độ.`,
words:b=>`Chọn ngẫu nhiên 5 từ tiếng Trung để người học (${lv(b.level)}) luyện đặt câu`+(b.desc?`, theo chủ đề "${b.desc}"`:`, gợi ý chủ đề ngẫu nhiên: ${b.seed}`)+`. 5 từ nên khác loại (danh từ, động từ, tính từ, trạng từ hoặc liên từ...) nhưng có thể ghép chung vào 1-3 câu hợp lý. Chỉ chọn từ đơn hoặc cụm cố định liền nhau, không chọn cấu trúc ngắt quãng như 一边…一边. Tránh các từ đã ra: ${JSON.stringify(b.prev)}.
Trả về JSON: {"words":[{"zh":"","pinyin":"","vi":""}]} đúng 5 phần tử.`,
wordscheck:b=>`Người học tiếng Trung (${lv(b.level)}) được giao 5 từ và phải đặt MỖI TỪ MỘT CÂU. Danh sách (theo thứ tự): ${JSON.stringify(b.words.map((w,k)=>({word:w,sentence:b.sentences[k]||''})))}
Nhận xét bằng tiếng Việt. Câu để trống hoặc không chứa từ được giao thì ok=false. ${ERR}
Trả về JSON: {"score":số 0-100,${BRK},"items":[{"word":"từ được giao","ok":true,"type":"loại lỗi chính (Ngữ pháp, Từ vựng, Sai chữ, Nội dung hoặc Chưa đặt câu), để rỗng nếu đúng","better":"câu đúng tiếng Trung (giữ câu của người học nếu đã đúng; nếu sai hoặc trống thì viết câu sửa/câu mẫu dùng từ đó)","pinyin":"pinyin của better","vi":"dịch better","why":"giải thích ngắn tiếng Việt, rỗng nếu đúng"}],"tip":"lời khuyên 1 câu"}
Yêu cầu: rất ngắn gọn; "items" đúng 5 phần tử theo thứ tự từ được giao; "why" dưới 20 chữ; câu mẫu đúng trình độ.`,
pronfb:b=>`Bạn là giáo viên phát âm tiếng Trung. Hãy NGHE kỹ file ghi âm đính kèm của người học (${lv(b.level)}). `+(b.text?`Câu người học được yêu cầu đọc: "${b.text}". `:'Người học nói tự do, không có câu mẫu. ')+`
Việc cần làm: (1) chép lại đúng những gì bạn NGHE được bằng chữ Hán giản thể và pinyin có dấu thanh. Tuyệt đối không tự sửa cho đúng và không thêm chữ bạn không nghe thấy; (2) `+(b.text?'so với câu mẫu để tìm chữ đọc sai, đọc thiếu, đọc thừa;':'tự đánh giá độ rõ ràng của phát âm;')+` (3) chấm thanh mẫu/vận mẫu, thanh điệu (thanh 1-4, thanh nhẹ, biến điệu của 不/一 và thanh 3 liên tiếp), độ trôi chảy.
Chỉ nêu lỗi khi bạn nghe thấy rõ; không chắc thì không nêu. Nếu không có giọng nói, quá ồn hoặc không phải tiếng Trung thì "heard" để rỗng, score 0 và nói rõ trong "tip". Giải thích bằng tiếng Việt.
Trả về JSON: {"heard":"chữ Hán nghe được","heardPinyin":"pinyin nghe được","score":số 0-100,"breakdown":{"tone":số 0-100,"sound":số 0-100,"fluency":số 0-100,"accuracy":số 0-100},"good":"điểm tốt, 1 câu","errors":[{"type":"Thanh điệu|Thanh mẫu|Vận mẫu|Thiếu chữ|Thừa chữ|Trôi chảy","word":"chữ hoặc âm bị lỗi","said":"pinyin bạn nghe được","better":"pinyin đúng","why":"mẹo sửa tiếng Việt dưới 15 chữ"}],"tip":"lời khuyên, 1-2 câu"}
Yêu cầu: trả lời ngay, rất ngắn gọn; "errors" tối đa 4 lỗi quan trọng nhất; "good" và "tip" mỗi cái 1 câu ngắn; "accuracy" là độ khớp với câu mẫu (nếu nói tự do thì bằng độ rõ ràng).`,
testgen:b=>{const L=b.level,band=L<=2?'Phần 1 mode "repeat" (nghe rồi nhắc lại): đúng 4 câu, mỗi câu 4-8 chữ. Phần 2: đúng 3 câu hỏi rất đơn giản về chủ đề (trả lời 1 câu ngắn). Phần 3: đề nói về chủ đề, người học nói 2-3 câu.':L<=4?'Phần 1 mode "repeat" (nghe rồi nhắc lại): đúng 3 câu, mỗi câu 10-18 chữ. Phần 2: đúng 2 câu hỏi về trải nghiệm cá nhân (trả lời 1-2 câu). Phần 3: đề nói về chủ đề, người học nói 4-5 câu.':L<=6?'Phần 1 mode "read" (đọc to): đúng 1 đoạn văn 2-3 câu, khoảng 50-80 chữ, đọc trôi chảy. Phần 2: đúng 2 câu hỏi nêu ý kiến và lý do. Phần 3: đề nói về chủ đề, người học nói 6-8 câu có mở đầu, ý chính, kết.':'Phần 1 mode "read" (đọc to): đúng 1 đoạn văn khoảng 90-130 chữ, từ vựng trừu tượng, có thành ngữ hoặc câu dài. Phần 2: đúng 2 câu hỏi quan điểm mang tính trừu tượng, cần lập luận. Phần 3: đề nói trong khoảng 1 phút (8-10 câu), có lập luận và dẫn chứng.';
return `Soạn một bài KIỂM TRA NÓI tiếng Trung cho người học (${lv(L)}) với chủ đề: "${b.theme}". Mọi nội dung phải nằm trong phạm vi bậc ${L}. ${band}
Trả về JSON: {"topicZh":"tên chủ đề tiếng Trung ngắn","topicVi":"nghĩa tiếng Việt","part1":{"mode":"repeat hoặc read","items":[{"zh":"","pinyin":"","vi":""}]},"part2":[{"zh":"câu hỏi","pinyin":"","vi":""}],"part3":{"zh":"đề bài nói bằng tiếng Trung","vi":"dịch tiếng Việt","hints":["3 gợi ý ý nói, tiếng Trung rất ngắn"]}}
Các phần phải liên quan đến chủ đề nhưng không lặp ý nhau.`},
testcheck:b=>`Chấm bài KIỂM TRA NÓI tiếng Trung của người học (${lv(b.level)}), chủ đề "${b.topic}". Câu trả lời có thể đến từ nhận diện giọng nói.
Phần 2 (trả lời câu hỏi): ${JSON.stringify(b.ans)}
Phần 3 (nói theo đề): ${JSON.stringify(b.talk)}
Nhận xét bằng tiếng Việt. Câu để trống thì 0 điểm, không liệt kê lỗi. ${ERR}
Trả về JSON: {"p2":{"score":số 0-100,"items":[{"score":số 0-100,"errors":[${ERRJ}],"model":"câu trả lời mẫu tiếng Trung đúng trình độ","vi":"dịch câu mẫu"}]},"p3":{"score":số 0-100,"errors":[${ERRJ}],"model":{"zh":"bài nói mẫu rút gọn 3-5 câu, đúng trình độ","pinyin":"pinyin","vi":"bản dịch"}},${BRK},"tip":"lời khuyên 1-2 câu"}
Yêu cầu: rất ngắn gọn; "items" đúng ${b.ans.length} phần tử theo thứ tự; mỗi "errors" của phần 2 tối đa 3 lỗi, của phần 3 tối đa 5 lỗi; "breakdown" tổng hợp cả hai phần.`,
structgen:b=>`Người học tiếng Trung (${lv(b.level)}) muốn luyện đặt câu với cấu trúc ngữ pháp: "${b.focus}".
`+(b.note?`Giải thích cấu trúc (từ giáo trình của người học): ${b.note}\n`:'')+`Hãy đưa ra đúng 3 câu TIẾNG VIỆT, mỗi câu một ngữ cảnh đời thường khác nhau, để người học dịch sang tiếng Trung bằng ĐÚNG cấu trúc này. Câu tiếng Việt ngắn gọn, tự nhiên; từ vựng tiếng Trung tương ứng nằm trong phạm vi bậc ${b.level}; ý câu phải dịch tự nhiên được bằng cấu trúc đó (không ép gượng). Tránh các câu đã ra: ${JSON.stringify(b.prev)}.
Trả về JSON: {"items":[{"vi":"câu tiếng Việt cần dịch","hint":"1-3 từ tiếng Trung gợi ý kèm pinyin và nghĩa, ví dụ: 超市 (chāoshì: siêu thị); để rỗng nếu không cần"}]} đúng 3 phần tử.`,
structcheck:b=>`Người học tiếng Trung (${lv(b.level)}) luyện đặt câu với cấu trúc ngữ pháp: "${b.focus}".
`+(b.note?`Giải thích cấu trúc (từ giáo trình của người học): ${b.note}\n`:'')+`Mỗi bài gồm một câu tiếng Việt và câu tiếng Trung người học viết: ${JSON.stringify(b.ans.map(x=>({viet:x.q,zh:x.a})))}
Nhận xét bằng tiếng Việt. Với mỗi câu kiểm tra: (1) có dùng ĐÚNG cấu trúc yêu cầu không ("used"), (2) lỗi ngữ pháp, (3) lỗi từ vựng hoặc dùng sai từ, (4) nghĩa có khớp câu tiếng Việt không. Câu để trống: used=false, score 0, không liệt kê lỗi. ${ERR}
Trả về JSON: {"score":số 0-100,${BRK},"items":[{"used":true,"score":số 0-100,"errors":[${ERRJ}],"better":"câu mẫu đúng, dùng đúng cấu trúc (giữ câu của người học nếu đã đúng)","pinyin":"pinyin của better","vi":"dịch better"}],"tip":"lời khuyên 1 câu"}
Yêu cầu: rất ngắn gọn; "items" đúng ${b.ans.length} phần tử theo thứ tự; mỗi câu tối đa 3 lỗi; nếu người học không dùng cấu trúc yêu cầu thì thêm một lỗi type "Ngữ pháp" nói rõ thiếu cấu trúc nào; câu mẫu đúng trình độ.`
};
// Kiểm tra và làm sạch kết quả AI của phần luyện phản xạ
function rfFix(T,out,b){
 const str=(v,n=300)=>String(v??'').slice(0,n),arr=v=>Array.isArray(v)?v:[],bad=()=>{throw new Error('AI trả về chưa đúng định dạng, thử lại.')};
 if(!out||typeof out!=='object')bad();
 const isBool=x=>x&&typeof x.ok==='boolean';
 if(T==='rfgen'){out.groups=arr(out.groups).slice(0,b.themes.length).map(g=>({items:arr(g&&g.items).filter(x=>x&&x.zh&&x.vi&&(b.kind!=='qa'||x.a)).slice(0,5).map(x=>({zh:str(x.zh),pinyin:str(x.pinyin),vi:str(x.vi),a:str(x.a),aPinyin:str(x.aPinyin),altZh:arr(x.altZh).slice(0,3).map(y=>str(y)),altVi:arr(x.altVi).slice(0,3).map(y=>str(y))}))})).filter(g=>g.items.length);if(!out.groups.length)bad()}
 if(T==='rfcheck'&&!isBool(out))bad();
 if(T==='rfmark'&&(!Array.isArray(out.items)||out.items.length!==b.items.length||!out.items.every(isBool)))bad();
 if(T==='rfsum'){if(!Array.isArray(out.groups))bad();out.groups=out.groups.filter(Boolean).slice(0,6).map(g=>({...g,examples:arr(g.examples).filter(Boolean).slice(0,2)}))}
 if(T==='rfdrill'){const n=s=>str(s).replace(/[^\u3400-\u9fff0-9a-zA-Z]/g,'').toLowerCase();
  out.items=arr(out.items).filter(x=>x&&x.q&&x.answer).map(x=>({type:x.type,q:str(x.q),answer:str(x.answer),parts:arr(x.parts).map(y=>str(y,40)).filter(y=>n(y)),options:[...new Set(arr(x.options).map(y=>str(y,60)))],alts:arr(x.alts).slice(0,5).map(y=>str(y)),focus:str(x.focus,80),why:str(x.why,150)}))
   .filter(x=>x.type==='trans'||(x.type==='order'&&x.parts.length>=2&&x.parts.length<=12&&n(x.parts.join(''))===n(x.answer))||(x.type==='choice'&&x.options.length>=2&&x.options.includes(x.answer))).slice(0,12);
  out.items.forEach(x=>{if(x.type==='choice')x.alts=[]});if(out.items.length<3)bad()}
}
const THEMES=['ăn uống','du lịch','công việc','trường học','mua sắm','gia đình','sức khỏe','thời tiết','thể thao','công nghệ','sở thích','giao thông','nhà cửa','bạn bè','lễ hội'];
const TH_LOW=[...THEMES,'bữa sáng','đi khám bệnh','hỏi đường','thuê nhà','gọi điện thoại','sinh nhật','mua quần áo','đi xe buýt','nuôi thú cưng','cuối tuần'];
const TH_MID=['học ngoại ngữ','làm việc nhóm','du lịch tự túc','ăn uống lành mạnh','mạng xã hội','mua sắm trực tuyến','văn hóa truyền thống','thành phố thay đổi','khởi nghiệp','hoạt động tình nguyện','tiết kiệm tiền','thói quen mỗi ngày'];
const TH_HI=['bảo vệ môi trường','giáo dục và tương lai','trí tuệ nhân tạo','toàn cầu hóa','già hóa dân số','áp lực công việc','di sản văn hóa','phát triển bền vững','tin giả trên mạng','cân bằng công việc','đô thị hóa','giao lưu văn hóa'];
const pickTheme=(L,prev)=>{const pool=(L<=3?TH_LOW:L<=6?[...TH_LOW,...TH_MID]:[...TH_MID,...TH_HI]),f=pool.filter(t=>!prev.includes(t.slice(0,20)));const a=f.length?f:pool;return a[Math.floor(Math.random()*a.length)]};
const MODELS=[MODEL,...(process.env.GEMINI_FALLBACK||'gemini-flash-lite-latest').split(',').map(x=>x.trim()).filter(x=>x&&x!==MODEL)];
const CHAT_MODEL=process.env.GEMINI_CHAT_MODEL||'gemini-flash-lite-latest';
const FB=process.env.GEMINI_FEEDBACK_MODEL||CHAT_MODEL;
const FBM=[FB,...MODELS.filter(m=>m!==FB)];
const CHATM=[CHAT_MODEL,...MODELS.filter(m=>m!==CHAT_MODEL)];
// Model riêng cho hội thoại nhân vật (cần văn phong tự nhiên hơn tốc độ). Mặc định dùng model chính; muốn nhanh/rẻ hơn thì đặt GEMINI_DIALOG_MODEL=gemini-flash-lite-latest
const DIALOG_MODEL=process.env.GEMINI_DIALOG_MODEL||MODEL,DLGM=[DIALOG_MODEL,...MODELS.filter(m=>m!==DIALOG_MODEL)];
// Model riêng cho việc TẠO BÀI (persona + kịch bản, chạy một lần nên đáng dùng model mạnh nhất). Không đặt biến thì giữ như cũ.
const SCN=(process.env.GEMINI_SCENARIO_MODEL||'').trim(),SCM=SCN?[SCN,...MODELS.filter(m=>m!==SCN)]:MODELS;
const AUD=process.env.GEMINI_AUDIO_MODEL||MODEL,AM=[AUD,...(process.env.GEMINI_AUDIO_FALLBACK||'').split(',').map(x=>x.trim()).filter(x=>x&&x!==AUD)];   // model chấm phát âm: mặc định dùng model mạnh
const AUDIO_OK=/^audio\/(wav|x-wav|wave|mp3|mpeg|aac|ogg|flac|aiff|x-aiff|webm|mp4|x-m4a|m4a)$/;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Mức suy nghĩ: Gemini 3.x dùng thinkingLevel, 2.5 dùng thinkingBudget. Thử lần lượt và nhớ phương án chạy được cho từng model.
const TL=(process.env.GEMINI_THINKING_LEVEL||'low').trim().toLowerCase(),TV=[{thinkingLevel:TL},{thinkingBudget:0},null],TSTART=['default','none'].includes(TL)?2:0,THINK=new Map(),THINK_ERR=/think|budget|level/i;
// Khóa nào bị 429/401 thì nghỉ một lúc, request sau ưu tiên khóa còn khỏe (thay cho biến toàn cục ki)
const KCOOL=new Map();
const pickKey=()=>{const n=Date.now(),ready=KEYS.filter(k=>(KCOOL.get(k)||0)<=n),pool=ready.length?ready:[...KEYS].sort((x,y)=>(KCOOL.get(x)||0)-(KCOOL.get(y)||0)).slice(0,1);return pool[Math.floor(Math.random()*pool.length)]||''};
// Schema chấm phát âm: ép Gemini trả JSON đúng khuôn, ít lỗi parse hơn và gọn hơn
const PI={type:'INTEGER'},PS={type:'STRING'};
const PRON_SCHEMA={type:'OBJECT',properties:{heard:PS,heardPinyin:PS,score:PI,breakdown:{type:'OBJECT',properties:{tone:PI,sound:PI,fluency:PI,accuracy:PI},required:['tone','sound','fluency','accuracy']},good:PS,errors:{type:'ARRAY',maxItems:4,items:{type:'OBJECT',properties:{type:{type:'STRING',enum:['Thanh điệu','Thanh mẫu','Vận mẫu','Thiếu chữ','Thừa chữ','Trôi chảy']},word:PS,said:PS,better:PS,why:PS},required:['type','word','said','better','why']}},tip:PS},required:['heard','heardPinyin','score','breakdown','good','errors','tip']};
// ===== Chấm phát âm: bê nguyên cách làm của main.py (Python) sang đây =====
const PRON_MODEL=process.env.GEMINI_PRON_MODEL||process.env.GEMINI_AUDIO_MODEL||process.env.GEMINI_MODEL||'gemini-3.5-flash';
const PSC={type:'OBJECT',properties:{transcript:PS,score:PI,accuracy:PI,initials:PI,finals:PI,tones:PI,fluency:PI,confidence:{type:'STRING',enum:['high','medium','low']},heard:{type:'BOOLEAN'},feedback:PS,issues:{type:'ARRAY',maxItems:3,items:{type:'OBJECT',properties:{syllable:PS,expected:PS,problem:PS,tip:PS},required:['syllable','expected','problem','tip']}}},required:['transcript','score','accuracy','initials','finals','tones','fluency','confidence','heard','feedback','issues']};
async function pronGem(b,audio){
 const n=v=>Math.max(0,Math.min(100,Math.round(+v)||0));
 const instr='Bạn là giáo viên ngữ âm tiếng Trung phổ thông. Hãy nghe trực tiếp âm thanh, không dùng câu mẫu để tự điền những phần không nghe được. '
  +`Câu mẫu: ${b.text||'không có (người học nói tự do)'}. Pinyin chuẩn: ${b.pinyin||'không có'}. `
  +'Chép lại chính xác lời người học thực sự nói. Đánh giá riêng độ khớp chữ, phụ âm đầu (声母), vận mẫu (韵母), thanh điệu (声调) và độ trôi chảy. '
  +'Chú ý thanh 2/3, thanh nhẹ, biến điệu thanh 3 và các cặp zh/ch/sh với z/c/s, j/q/x, n/l, -n/-ng. '
  +'Chỉ nêu lỗi khi nghe có bằng chứng rõ; không suy đoán thanh điệu từ chữ nhận diện. '
  +'Nếu âm thanh nhiễu, quá ngắn, bị cắt hoặc không nghe rõ, confidence=low, heard=false và các điểm phải là 0; nói rõ cần ghi âm lại. '
  +'Điểm chỉ là ước lượng luyện tập, không phải phép đo ngữ âm chuẩn. Trả về JSON đúng schema, issues tối đa 3 mục quan trọng nhất; feedback chỉ 1 câu ngắn, mỗi problem và tip không quá 10 từ. Trả lời ngay, không giải thích dài.';
 const{o,model,ms}=await audioGem(instr,'Hãy nghe và phân tích bản ghi âm này.',PSC,audio);
 const ok=o.heard===true&&o.confidence!=='low';
 return{heard:String(o.transcript||''),heardPinyin:'',score:ok?n(o.score):0,breakdown:{tone:n(o.tones),sound:n(((+o.initials||0)+(+o.finals||0))/2),fluency:n(o.fluency),accuracy:n(o.accuracy)},good:String(o.feedback||''),errors:(Array.isArray(o.issues)?o.issues:[]).slice(0,3).map(x=>({type:'Phát âm',word:String(x.syllable||''),said:String(x.problem||''),better:String(x.expected||''),why:String(x.tip||'')})),tip:ok?'':'Âm thanh chưa rõ, hãy ghi âm lại ở nơi yên tĩnh.',ms,model}}
// Micro dùng chung: Gemini nghe bản ghi và chép lại nguyên văn (không biết đáp án nên không tự sửa theo đáp án)
async function sttGem(audio){
 const instr='Hãy nghe bản ghi âm của một người đang học tiếng Trung và chép lại ĐÚNG NGUYÊN VĂN những gì họ nói, tiếng Trung viết chữ Hán giản thể (nếu họ nói ngôn ngữ khác thì chép đúng ngôn ngữ đó). TUYỆT ĐỐI không sửa ngữ pháp, không đổi từ, không đổi thứ tự, không thêm hay bớt chữ, không dịch. Được thêm dấu câu. Nếu không có ai nói hoặc không nghe rõ thì heard=false và text rỗng; không đoán.';
 const{o,ms}=await audioFast(instr,'Chép lại bản ghi âm này.',{type:'OBJECT',properties:{heard:{type:'BOOLEAN'},text:PS},required:['heard','text']},audio);
 return{heard:o.heard===true,text:o.heard===true?String(o.text||'').slice(0,1500):'',ms}}
// Chấm câu luyện phản xạ: Gemini nghe trực tiếp bản ghi gốc
const RFA={type:'OBJECT',properties:{status:{type:'STRING',enum:['answered','silent','unclear']},said:PS,ok:{type:'BOOLEAN'},type:PS,wrong:PS,better:PS,pinyin:PS,why:PS},required:['status','said','ok','type','wrong','better','pinyin','why'],propertyOrdering:['status','said','ok','type','wrong','better','pinyin','why']};
async function rfHear(b,audio){
 const x=b.items[0],lang=x.dir==='zv'?'tiếng Việt':'tiếng Trung phổ thông';
 const instr=`Bạn chấm một câu LUYỆN PHẢN XẠ của người học tiếng Trung (${lv(b.level)}). Hãy NGHE trực tiếp bản ghi âm và chấm. Người học được yêu cầu trả lời bằng ${lang}. ${RFRULE.replace(/ Nếu voice=true.*?nhầm\./,'')} Bài: ${JSON.stringify({dir:x.dir,q:x.q,ref:x.ref,...(x.focus?{focus:x.focus}:{})})}. Nếu bài có "focus" thì câu trả lời phải dùng đúng điểm đó. `
  +'"said" ghi đúng nguyên văn những gì nghe được (tiếng Trung viết chữ giản thể), giữ nguyên từ sai, thứ tự sai, chỗ thiếu hoặc thừa; TUYỆT ĐỐI không tự sửa và không lấy đáp án mẫu để điền vào phần không nghe được. Ngập ngừng, ờ, à, nói lại để tự sửa thì xét câu cuối cùng. '
  +'Chỉ chấm đúng sai của câu (nghĩa, từ, trật tự từ, ngữ pháp), không chấm chi tiết thanh điệu; chỉ khi phát âm sai đến mức thành từ khác hoặc không hiểu được mới tính sai, type "Phát âm". '
  +'status: "silent" nếu không có ai nói; "unclear" nếu có tiếng nói nhưng nhiễu hoặc không nghe rõ để chấm; còn lại "answered". Khi không phải "answered" thì ok=false và said rỗng. '
  +'type: nếu sai chọn Trật tự từ, Dùng từ, Thiếu từ, Thừa từ, Ngữ pháp, Hiểu sai nghĩa, Phát âm hoặc Nội dung; đúng thì rỗng. "wrong": đoạn sai chép nguyên văn từ said, rỗng nếu đúng. '
  +`Nếu ok=true thì type, wrong, better, pinyin, why đều để rỗng. Nếu sai: "better": MỘT câu đúng bằng ${lang}; "pinyin": pinyin của better nếu là tiếng Trung; "why": lỗi sai bằng tiếng Việt dưới 15 chữ. Trả lời ngay, không giải thích dài.`;
 const{o,ms}=await audioFast(instr,'Hãy nghe bản ghi âm này và chấm.',RFA,audio);
 if(!o||typeof o.ok!=='boolean'||!['answered','silent','unclear'].includes(o.status))throw new Error('AI trả về chưa đúng định dạng, thử lại.');
 return{...o,ms}}
// Đường nhanh: model nhẹ, suy nghĩ ít nhất có thể; lỗi hoặc quá chậm thì quay về model chấm phát âm
const FAST_AUDIO=process.env.GEMINI_FAST_AUDIO_MODEL||CHAT_MODEL;
const FAST_TV=[{thinkingLevel:'minimal'},{thinkingBudget:0},{thinkingLevel:'low'},null],FAST_THINK=new Map();
async function audioFast(instr,ask,schema,audio){
 const t0=Date.now();
 try{return await audioGem(instr,ask,schema,audio,{model:FAST_AUDIO,tv:FAST_TV,think:FAST_THINK,start:0,limit:12000})}
 catch(e){console.log('audio nhanh lỗi, chuyển sang',PRON_MODEL,String(e.message).slice(0,160));const r=await audioGem(instr,ask,schema,audio);return{...r,ms:Date.now()-t0}}}
// Model dự phòng cho chấm phát âm: model chính quá tải (503) / hết lượt (429) thì tự chuyển sang model kế tiếp
const PRON_FB=(process.env.GEMINI_PRON_FALLBACK||'gemini-flash-latest,gemini-flash-lite-latest').split(',').map(x=>x.trim()).filter(Boolean);
async function audioGem(instr,ask,schema,audio,opt={}){
 if(opt.model)return audioGem1(instr,ask,schema,audio,opt);   // đường nhanh tự có dự phòng riêng (audioFast)
 const list=[...new Set([PRON_MODEL,...PRON_FB])];let err;
 for(let i=0;i<list.length;i++){
  try{const r=await audioGem1(instr,ask,schema,audio,{model:list[i],limit:i?20000:45000});if(i)console.warn(`[model dự phòng, chấm giọng] ${list[0]} -> ${list[i]}`);return r}
  catch(e){err=e;console.log('chấm giọng lỗi',list[i],String(e.message).slice(0,140));if(!e.fallback)throw e}}
 throw Object.assign(new Error('Các model Gemini đang quá tải, thử lại sau ít phút.'),{code:err&&err.code})}
async function audioGem1(instr,ask,schema,audio,opt={}){
 const t0=Date.now(),model=opt.model||PRON_MODEL,tvs=opt.tv||TV,think=opt.think||THINK,start=opt.start??TSTART,limit=opt.limit||45000;
 const mk=vi=>JSON.stringify({systemInstruction:{parts:[{text:instr}]},contents:[{role:'user',parts:[{text:ask},audio]}],generationConfig:{responseMimeType:'application/json',responseSchema:schema,...(tvs[vi]?{thinkingConfig:tvs[vi]}:{})}});
 let last='',swaps=0,over=false;
 for(let t=0;t<6;t++){
  const left=limit-(Date.now()-t0);if(left<3000)break;
  const key=pickKey(),vi=think.get(model)??start;
  let r;try{r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',signal:AbortSignal.timeout(left),headers:{'Content-Type':'application/json','x-goog-api-key':key},body:mk(vi)})}
  catch{last='Gemini không phản hồi kịp, thử lại.';break}
  if(r.ok){const j=await r.json(),x=(j.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');let o;
   try{o=JSON.parse(x)}catch{last='Gemini trả kết quả phân tích không hợp lệ. Hãy thử lại.';continue}
   console.log('audio',model,Date.now()-t0+'ms','think',JSON.stringify(tvs[vi]));
   return{o,model,ms:Date.now()-t0}}
  let m='';try{m=(await r.json()).error?.message||''}catch{}
  last=`Gemini lỗi ${r.status} (model: ${model}): ${m}`.slice(0,300);
  const bad=r.status===401||r.status===403||(r.status===400&&/API key/i.test(m));
  if(r.status>=500){   // quá tải là lỗi của MODEL, không phải của khóa: không cho khóa nghỉ, chờ chút thử lại 1 lần rồi sang model khác
   if(!over){over=true;await sleep(800);continue}
   throw Object.assign(new Error(last),{fallback:true})}
  if(r.status===429||bad){KCOOL.set(key,Date.now()+(bad?900e3:(/per ?day|daily/i.test(m)?3600e3:90e3)));
   if(KEYS.length>1&&swaps<KEYS.length-1){swaps++;continue}
   if(bad)throw new Error('Khóa Gemini không hợp lệ hoặc bị từ chối. Kiểm tra GEMINI_API_KEYS trên Render.');
   throw Object.assign(new Error('Gemini đang giới hạn lượt. Hãy đợi một chút rồi thử lại.'),{code:429,fallback:true})}
  if(r.status===400&&tvs[vi]&&THINK_ERR.test(m)){think.set(model,vi+1);continue}
  if(r.status===404)throw Object.assign(new Error(`Gemini không tìm thấy model '${model}'. Hãy đổi GEMINI_PRON_MODEL hoặc GEMINI_MODEL.`),{fallback:true});
  throw new Error(last)}
 throw Object.assign(new Error(last||'Gemini không phản hồi, thử lại.'),{fallback:true})}
async function gem(prompt,models=MODELS,maxTok=0,extra=[],opt={}){
 let last='',t0=Date.now(),quota=false;const TOTAL=opt.total||55000;
 for(const model of models){let swaps=0;
  for(let t=0;t<3;t++){
   const left=TOTAL-(Date.now()-t0);
   if(left<3000)throw new Error('Gemini phản hồi quá lâu, thử lại sau ít phút. '+last.slice(0,120));
   const key=pickKey(),vi=THINK.get(model)??TSTART;
   const cfg={responseMimeType:'application/json',temperature:opt.temp??0.8};if(opt.schema)cfg.responseSchema=opt.schema;if(maxTok)cfg.maxOutputTokens=maxTok;if(TV[vi])cfg.thinkingConfig=opt.tl&&TV[vi].thinkingLevel?{thinkingLevel:opt.tl}:TV[vi];
   let r;try{r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',signal:AbortSignal.timeout(Math.min(opt.timeout||25000,left)),headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{parts:[...extra,{text:prompt}]}],generationConfig:cfg})})}
   catch(e){last=`Model ${model} không phản hồi kịp.`;break}
   if(r.ok){const j=await r.json();const c=j.candidates?.[0],x=(c?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');
    try{const o=JSON.parse(x.replace(/```json|```/g,'').trim());if(model!==models[0])console.warn(`[model dự phòng] ${models[0]} -> ${model}. Lý do: ${last.slice(0,160)}`);return o}catch{last='AI trả về dữ liệu lỗi'+(c?.finishReason==='MAX_TOKENS'?' (bị cắt do hết token)':'')+', thử lại.';continue}}
   let m='';try{m=(await r.json()).error?.message||''}catch{}
   last=`Gemini lỗi ${r.status} (model: ${model}): ${m}`.slice(0,300);
   const badKey=r.status===401||r.status===403||(r.status===400&&/API key/i.test(m));
   if(r.status===429||badKey){KCOOL.set(key,Date.now()+(badKey?900e3:/per ?day|daily/i.test(m)?3600e3:90e3));
    if(KEYS.length>1&&swaps<KEYS.length-1){swaps++;t--;continue}
    if(badKey)throw new Error('Khóa Gemini không hợp lệ hoặc bị từ chối. Kiểm tra GEMINI_API_KEYS trên Render ('+KEYS.length+' khóa đang nhận).');
    if(t<1){await sleep(2500);continue}quota=true;break}
   if(r.status===400&&TV[vi]&&THINK_ERR.test(m)){THINK.set(model,vi+1);t--;continue}   // model không nhận kiểu suy nghĩ này → đổi phương án, nhớ cho lần sau
   if(r.status===404)break;
   if(r.status>=500){if(t>=1&&model!==models[models.length-1])break;await sleep(1000*(t+1));continue}   // quá tải: thử lại một lần rồi sang model dự phòng
   throw new Error(last);
  }
 }
 if(quota)throw Object.assign(new Error('Hết lượt miễn phí tạm thời, thử lại sau ít phút.'),{code:429});
 throw new Error(/50\d|kịp/.test(last)?'Gemini đang quá tải hoặc chậm, thử lại sau ít phút. ('+last.slice(0,120)+')':last);
}
function chatReq(b){
 const full=P.chat(b),i=full.indexOf('Lịch sử (role'),j=full.indexOf('LƯỢT NÀY:');
 const sys=(i>0&&j>i?full.slice(0,i)+full.slice(j):full)+'\nLưu ý: tin nhắn "(对话开始)" hoặc "(继续)" chỉ là tín hiệu hệ thống, không phải lời người học; các lượt role model là CHÍNH BẠN (nhân vật) đã nói.';
 const C=[];
 for(const x of b.history||[]){const role=x.role==='me'?'user':'model',t=String(x.zh||'').trim();if(!t)continue;
  if(C.length&&C[C.length-1].role===role)C[C.length-1].parts[0].text+=' '+t;else C.push({role,parts:[{text:t}]})}
 if(!C.length||C[0].role!=='user')C.unshift({role:'user',parts:[{text:'(对话开始)'}]});
 if(C[C.length-1].role==='model')C.push({role:'user',parts:[{text:'(继续)'}]});
 return {system:sys,contents:C}}
const CHAT_TL=(process.env.GEMINI_CHAT_THINKING||'minimal').trim().toLowerCase();   // chat ưu tiên tốc độ: gần như không suy nghĩ
async function gemStream(prompt,res,models=CHATM){
 let last='',quota=false;ki=(ki+1)%Math.max(KEYS.length,1);
 for(const model of models){let think=true,rot=0;
  for(let t=0;t<2;t++){
   const ac=new AbortController();let tm=setTimeout(()=>ac.abort(),12000);res.on('close',()=>ac.abort());const vi=THINK.get(model+'#c')??TSTART,cfg={temperature:0.95,topP:0.95,maxOutputTokens:800};if(TV[vi])cfg.thinkingConfig=TV[vi].thinkingLevel?{thinkingLevel:CHAT_TL}:TV[vi];
   let r;try{r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,{method:'POST',signal:ac.signal,headers:{'Content-Type':'application/json','x-goog-api-key':KEYS[ki]},body:JSON.stringify(typeof prompt==='string'?{contents:[{parts:[{text:prompt}]}],generationConfig:cfg}:{systemInstruction:{parts:[{text:prompt.system}]},contents:prompt.contents,generationConfig:cfg})})}
   catch{if(res.destroyed)return;last=`Model ${model} không phản hồi kịp.`;break}
   if(!r.ok){let m='';try{m=(await r.json()).error?.message||''}catch{}
    last=`Gemini lỗi ${r.status} (model: ${model}): ${m}`.slice(0,300);
    if(KEYS.length>1&&(r.status===429||r.status===401||r.status===403||(r.status===400&&/API key/i.test(m)))&&rot<KEYS.length-1){rot++;ki=(ki+1)%KEYS.length;t--;continue}
    if(r.status===400&&TV[vi]&&THINK_ERR.test(m)){THINK.set(model+'#c',vi+1);t--;continue}
    if(r.status===429){quota=true;break}
    if(r.status===404||r.status>=500)break;
    throw new Error(r.status===401||/API key not valid/i.test(m)?'Khóa Gemini không hợp lệ. Kiểm tra GEMINI_API_KEYS trên Render ('+KEYS.length+' khóa đang nhận).':last)}
   if(model!==models[0])console.warn(`[model dự phòng, chat] ${models[0]} -> ${model}. Lý do: ${last.slice(0,160)}`);
   clearTimeout(tm);tm=setTimeout(()=>ac.abort(),30000);res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'});
   const dec=new TextDecoder();let buf='';
   try{for await(const ch of r.body){buf+=dec.decode(ch,{stream:true});let i;
    while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!line.startsWith('data:'))continue;
     try{const j=JSON.parse(line.slice(5));const x=(j.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');if(x)res.write(x)}catch{}}}}catch{}
   clearTimeout(tm);res.end();return}}
 if(quota)throw Object.assign(new Error('Hết lượt miễn phí tạm thời, thử lại sau ít phút.'),{code:429});
 throw new Error(last||'Gemini không phản hồi, thử lại.')}

/* ===== HỘI THOẠI TRỰC TIẾP (viết lại) =====
   - Không stream: một lần gọi, trả về cả câu. Model chậm (>14s) hoặc quá tải (503) thì tự đổi sang model kế tiếp.
   - Prompt ngắn, bám tình huống, theo bậc HSK (từ vựng + cấu trúc), hỗ trợ "AI nói trước" / "người học nói trước".
   - Model: GEMINI_LIVE_MODEL (mặc định = GEMINI_DIALOG_MODEL), dự phòng GEMINI_LIVE_FALLBACK, rồi flash-lite, rồi các model còn lại. */
const LIVE_M=[...new Set([(process.env.GEMINI_LIVE_MODEL||'').trim()||DIALOG_MODEL,...(process.env.GEMINI_LIVE_FALLBACK||'').split(',').map(x=>x.trim()).filter(Boolean),CHAT_MODEL,...MODELS])];
const LIVE_THINK=new Map(),LIVE_TV=[{thinkingLevel:'minimal'},{thinkingBudget:0},{thinkingLevel:'low'},null];
const HAN=/[\u4e00-\u9fff]/;
const LABEL=/^\s*(?:Nhân vật|Người học|AI|Bot|NPC|Assistant|Model|对方|助手|角色|服务员|老板|店员|同事|朋友|医生|老师|客人|顾客|司机|经理|警察|店主|学生)\s*[:：]\s*/i;   // chỉ bỏ nhãn vai, không cắt nhầm câu như "我告诉你：…"
const LCAP=[0,14,24,34,44,54,66,90,120,120];   // trần số chữ mỗi lượt theo bậc 1-9 (hơi rộng hơn hồ sơ, chỉ để chặn khi model nói quá dài)
const capLive=(s,n)=>{const c=LCAP[Math.min(9,Math.max(1,n|0))]||66;if(s.length<=c)return s;const m=s.slice(0,c).match(/^[\s\S]*[。！？!?]/);return m?m[0]:s};
const cleanLive=(s,n)=>capLive(String(s||'').replace(/```[a-z]*/gi,'').replace(/[（(][^）)]*[）)]/g,'').replace(LABEL,'').replace(/\s*\n+\s*/g,' ').replace(/^["“”「『\s]+|["“”」』\s]+$/g,'').trim(),n).slice(0,220);
const sg=(ms,s)=>{const c=new AbortController(),tm=setTimeout(()=>c.abort(),ms);tm.unref&&tm.unref();c.signal.addEventListener('abort',()=>clearTimeout(tm),{once:true});if(s){if(s.aborted)c.abort();else s.addEventListener('abort',()=>c.abort(),{once:true})}return c.signal};   // timeout + huỷ khi khách đóng kết nối
const VSCHEMA={type:'OBJECT',properties:{heard:{type:'BOOLEAN'},said:{type:'STRING'},reply:{type:'STRING'}},required:['heard','said','reply'],propertyOrdering:['heard','said','reply']};
const VRULE='\n\nLƯỢT NÓI BẰNG GIỌNG: lượt cuối của người học là BẢN GHI ÂM đính kèm. Hãy nghe rồi trả về JSON {"heard":true|false,"said":"…","reply":"…"}. "said" là lời người học chép ĐÚNG NGUYÊN VĂN bằng chữ Hán giản thể (tuyệt đối không sửa ngữ pháp, không đổi từ, không dịch; được thêm dấu câu). "reply" là lời nhân vật đáp lại, theo đúng mọi quy tắc ở trên (chỉ chữ Hán, một đoạn liền, đúng bậc). Nếu không có ai nói, chỉ có tiếng ồn, hoặc không nghe rõ: heard=false, said và reply để rỗng, không đoán.';
function liveReq(b,audio){
 const n=Math.min(9,Math.max(1,+b.level||2)),h=b.history||[],me=h.filter(x=>x.role==='me').length,np=h.length-me,lastNpc=[...h].reverse().find(x=>x.role!=='me'),meN=me+(audio?1:0);
 const turn=(!h.length&&!audio)
  ?'LƯỢT NÀY: bạn là người MỞ ĐẦU cuộc trò chuyện. Nói MỘT câu mở đầu đúng vai và đúng tình huống như ngoài đời thật, dẫn người học vào việc cần làm. Để người học dễ đáp, nên kết bằng một câu hỏi ngắn hoặc một lời mời. Không chào hỏi kiểu dịch vụ dài dòng.'
  :'LƯỢT NÀY: đáp lại lời cuối của người học. '+(lastNpc&&askedQ(lastNpc.zh)?'Lượt trước bạn đã hỏi nên lượt này KHÔNG đặt câu hỏi, chỉ phản ứng rồi nêu thêm một ý hoặc một chi tiết để người học nói tiếp. ':'Cuối lượt có thể có MỘT câu hỏi ngắn nếu thật tự nhiên. ')+(meN===10||(meN>10&&meN%4===0)?'Cuộc trò chuyện đã khá dài: có thể khép lại tự nhiên (chốt việc, hẹn, chào tạm biệt), nhưng nếu người học vẫn muốn nói thì cứ tiếp tục. ':(np>=3&&np%3===0?'Có thể thêm một chi tiết mới hoặc chuyển ý nhẹ trong phạm vi tình huống để cuộc nói chuyện không đứng yên. ':''));
 const sys=[
  `Bạn đang NHẬP VAI trong buổi luyện hội thoại trực tiếp với một người học tiếng Trung. Bạn là ${b.partner||'một người bạn'}, một NGƯỜI THẬT, không phải trợ lý, không phải giáo viên, không kiểm tra hay giảng bài.`,
  `TÌNH HUỐNG (luôn bám sát, đây là lý do hai người đang nói chuyện): ${b.context||'trò chuyện đời thường'}.${cpTxt(b)}`,
  lv(n,1),
  `TRÌNH ĐỘ (ưu tiên số một): mọi chữ bạn viết phải nằm trong vốn từ và ngữ pháp của bậc ${n}. Nếu một ý chỉ nói được bằng từ vượt bậc thì nói đơn giản hơn hoặc đổi ý, tuyệt đối không dùng từ vượt bậc. Ở bậc thấp, sự tự nhiên đến từ câu ngắn, từ đệm và nhắc lại lời người học, không phải từ phức tạp.`,
  lvc(n,1),
  `CẤU TRÚC ĐỂ NGƯỜI HỌC NGHE VÀ HỌC THEO: cứ khoảng 2-3 lượt, dùng tự nhiên MỘT mẫu câu trong mục "Ngữ pháp được dùng" của bậc ${n} (ưu tiên mẫu đặc trưng của bậc). Không ép nếu làm câu gượng.`+(b.focus?` Người học đang luyện cấu trúc "${b.focus}": hãy hỏi khéo để họ có dịp dùng nó (nếu cấu trúc vượt bậc thì chỉ gợi bằng câu hỏi, không tự dùng).`:''),
  `QUY TẮC HỘI THOẠI:
1. Bám tình huống và đúng vai. Nhân vật có việc của mình (gọi món, hỏi đường, trả giá...) nên đẩy cuộc nói chuyện tiến dần, không hỏi vu vơ. Người học lạc đề thì đáp ngắn rồi kéo nhẹ về việc đang làm.
2. Đáp ĐÚNG điều người học vừa nói: nhắc lại một mẩu lời họ rồi mới thêm ý. Đón cảm xúc trước, hỏi sau.
3. Mỗi lượt tối đa MỘT câu hỏi. Độ dài không đều, nhiều lượt chỉ vài chữ; không vượt mức trần của hồ sơ bậc.
4. Người học nói sai hoặc khó hiểu: KHÔNG bảo họ sai, không giảng. Đoán ý rồi nói lại bằng câu đúng ngay trong lời đáp (我买一个书 → 明白了，你想买一本书？). Hoàn toàn không hiểu thì hỏi lại bằng câu rất ngắn, rất đơn giản.
5. Giọng người thật: câu cụt, lược chủ ngữ khi đã rõ, từ đệm (呀 哦 嗯 哎) rải thưa, khen thì nhẹ hoặc không khen, không lặp cách mở đầu của lượt trước. Cấm giọng giáo trình: 很高兴和你聊天, 请问……, 接下来我们……, 你说得很棒, 感谢你的分享.
6. Chỉ viết lời nhân vật bằng chữ Hán giản thể, MỘT đoạn liền: không pinyin, không dịch tiếng Việt, không emoji, không mô tả hành động trong ngoặc, không xuống dòng, không đánh số, không tên nhân vật đứng đầu câu.`,
  turn,
  'Lưu ý: tin nhắn "(对话开始)" hoặc "(继续)" chỉ là tín hiệu hệ thống, không phải lời người học; các lượt role model là CHÍNH BẠN (nhân vật) đã nói.'
 ].join('\n\n')+(audio?VRULE:'');
 const C=[];
 for(const x of h){const role=x.role==='me'?'user':'model',t=String(x.zh||'').trim();if(!t)continue;
  if(C.length&&C[C.length-1].role===role)C[C.length-1].parts[0].text+=' '+t;else C.push({role,parts:[{text:t}]})}
 if(!C.length||C[0].role!=='user')C.unshift({role:'user',parts:[{text:'(对话开始)'}]});
 if(audio){const ap=[{inlineData:audio.inlineData},{text:'(Lượt này của người học là bản ghi âm ở trên.)'}];if(C[C.length-1].role==='user')C[C.length-1].parts.push(...ap);else C.push({role:'user',parts:ap})}
 else if(C[C.length-1].role==='model')C.push({role:'user',parts:[{text:'(继续)'}]});
 return{system:sys,contents:C,json:!!audio,n}}
async function liveGem(rq,sig){
 const t0=Date.now();let last='',quota=false;
 for(let mi=0;mi<LIVE_M.length;mi++){
  const model=LIVE_M[mi];let over=false,swaps=0;
  for(let t=0;t<5;t++){
   const left=38000-(Date.now()-t0);if(left<3000)break;
   const key=pickKey(),vi=LIVE_THINK.get(model)??0;
   const body=JSON.stringify({systemInstruction:{parts:[{text:rq.system}]},contents:rq.contents,generationConfig:{temperature:0.8,topP:0.95,maxOutputTokens:rq.json?900:700,...(rq.json?{responseMimeType:'application/json',responseSchema:VSCHEMA}:{}),...(LIVE_TV[vi]?{thinkingConfig:LIVE_TV[vi]}:{})}});
   let r;try{r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',signal:sg(Math.min((mi?10000:14000)+(rq.json?3000:0),left),sig),headers:{'Content-Type':'application/json','x-goog-api-key':key},body})}
   catch{if(sig&&sig.aborted)throw Object.assign(new Error('Khách đã đóng kết nối'),{code:499});last=`Model ${model} phản hồi chậm.`;break}
   if(r.ok){const j=await r.json(),raw=(j.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');let text,said='';
    if(rq.json){let o=null;try{o=JSON.parse(raw.replace(/```json|```/g,'').trim())}catch{}
     said=o&&o.heard===true?String(o.said||'').trim().slice(0,300):'';
     if(o&&(o.heard===false||(o.heard===true&&!said))){console.log('voice',model,Date.now()-t0+'ms','(không nghe rõ)');return{heard:false,text:'',said:'',model,ms:Date.now()-t0}}
     text=o?cleanLive(o.reply,rq.n):''}
    else text=cleanLive(raw,rq.n);
    if(text&&HAN.test(text)){console.log(rq.json?'voice':'live',model,Date.now()-t0+'ms',mi?'(dự phòng)':'');return{heard:true,said,text,model,ms:Date.now()-t0}}
    last=`Model ${model} trả câu rỗng hoặc không có chữ Hán.`;break}
   let m='';try{m=(await r.json()).error?.message||''}catch{}
   last=`Gemini lỗi ${r.status} (model: ${model}): ${m}`.slice(0,300);
   if(r.status===400&&LIVE_TV[vi]&&THINK_ERR.test(m)){LIVE_THINK.set(model,vi+1);continue}
   if(r.status===401||r.status===403||(r.status===400&&/API key/i.test(m))){KCOOL.set(key,Date.now()+900e3);if(KEYS.length>1&&swaps<KEYS.length-1){swaps++;continue}throw new Error('Khóa Gemini không hợp lệ hoặc bị từ chối. Kiểm tra GEMINI_API_KEYS trên Render ('+KEYS.length+' khóa đang nhận).')}
   if(r.status===429){quota=true;KCOOL.set(key,Date.now()+(/per ?day|daily/i.test(m)?3600e3:60e3));if(KEYS.length>1&&swaps<KEYS.length-1){swaps++;continue}break}
   if(r.status>=500){if(!over){over=true;await sleep(600);continue}break}   // quá tải: chờ chút thử lại 1 lần rồi sang model khác (không phạt khóa)
   break}
  console.log('hội thoại lỗi',model,last.slice(0,140))}
 if(quota)throw Object.assign(new Error('Hết lượt miễn phí tạm thời, thử lại sau ít phút.'),{code:429});
 throw new Error('Các model Gemini đang quá tải hoặc chậm, thử lại sau ít phút.')}
const HITS=new Map();setInterval(()=>{const n=Date.now();for(const[k,v]of HITS)if(n-v.t>60000)HITS.delete(k)},60000).unref();
function limited(req){const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim(),n=Date.now();let v=HITS.get(ip);if(!v||n-v.t>60000){v={t:n,c:0};HITS.set(ip,v)}return ++v.c>(+process.env.RATE_PER_MIN||40)}
let G={t:0,c:0};
const globalLimited=()=>{const n=Date.now();if(n-G.t>60000)G={t:n,c:0};return ++G.c>(+process.env.GLOBAL_PER_MIN||240)};
/* ---- Giọng AI: /api/tts (Gemini TTS -> PCM 24kHz 16-bit mono, base64) ---- */
const TTS_MODEL=process.env.GEMINI_TTS_MODEL||'gemini-3.1-flash-tts-preview',TTS_VOICES=['Kore','Puck','Charon','Fenrir','Aoede','Leda','Orus','Zephyr'];
async function ttsGem(text,voice,rate){const r=+rate||1,pace=r<=0.75?'very slowly and clearly, ':r<0.95?'slowly and clearly, ':r>1.1?'a bit faster than usual, ':'';
 const body=JSON.stringify({contents:[{parts:[{text:'Say '+pace+'in natural, relaxed, conversational Mandarin Chinese, like a friend chatting casually, with lively intonation and natural pauses (not like a news reader or a textbook): '+text}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}}}}});
 let last='',swaps=0;
 for(let t=0;t<4;t++){
  const key=pickKey();let r;
  try{r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`,{method:'POST',signal:AbortSignal.timeout(30000),headers:{'Content-Type':'application/json','x-goog-api-key':key},body})}
  catch{throw new Error('Gemini TTS không phản hồi kịp, thử lại.')}
  if(r.ok){const j=await r.json(),p=(j.candidates?.[0]?.content?.parts||[]).find(x=>x.inlineData&&x.inlineData.data);if(p)return p.inlineData.data;last='Gemini TTS không trả về âm thanh.';continue}
  let m='';try{m=(await r.json()).error?.message||''}catch{}
  last=`Gemini TTS lỗi ${r.status} (model: ${TTS_MODEL}): ${m}`.slice(0,300);
  const bad=r.status===401||r.status===403||(r.status===400&&/API key/i.test(m));
  if(r.status===429||bad||r.status>=500){KCOOL.set(key,Date.now()+(bad?900e3:r.status===429?(/per ?day|daily/i.test(m)?3600e3:90e3):15e3));if(KEYS.length>1&&swaps<KEYS.length-1){swaps++;continue}
   if(r.status===429)throw Object.assign(new Error('Gemini đang giới hạn lượt. Hãy đợi một chút rồi thử lại.'),{code:429});throw new Error(last)}
  if(r.status===404)throw new Error(`Gemini không tìm thấy model TTS '${TTS_MODEL}'. Hãy đổi biến GEMINI_TTS_MODEL.`);
  throw new Error(last)}
 throw new Error(last||'Gemini TTS không phản hồi, thử lại.')}
/* ---- Giọng Microsoft Edge TTS (Xiaoxiao, Yunxi...): gọi qua WebSocket, miễn phí, không cần khóa, trả MP3 ---- */
const crypto=require('crypto'),tls=require('tls');
const EDGE_VOICES={Xiaoxiao:'zh-CN-XiaoxiaoNeural',Xiaoyi:'zh-CN-XiaoyiNeural',Yunxi:'zh-CN-YunxiNeural',Yunjian:'zh-CN-YunjianNeural',Yunyang:'zh-CN-YunyangNeural',Yunxia:'zh-CN-YunxiaNeural'};
const EDGE_TOKEN='6A5AA1D4EAFF4E9FB37E23D68491D6F4',EDGE_VER=process.env.EDGE_TTS_VERSION||'143.0.3650.75',EDGE_HOST='api.msedgeservices.com';
let EDGE_SKEW=0;
// nhận 'Xiaoxiao', 'edge:Xiaoxiao' hoặc 'zh-CN-XiaoxiaoNeural'; trả '' nếu không phải giọng Edge
const edgeVoice=v=>{v=String(v||'');const k=v.replace(/^edge[:-]/i,'');return EDGE_VOICES[k]||(Object.values(EDGE_VOICES).includes(v)?v:'')};
const edgeGec=()=>{let t=Math.floor(Date.now()/1000)+EDGE_SKEW+11644473600;t-=t%300;return crypto.createHash('sha256').update((BigInt(t)*10000000n).toString()+EDGE_TOKEN).digest('hex').toUpperCase()};
const jsDate=()=>new Date().toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+) GMT$/,'$1 $3 $2 $4 $5 GMT+0000 (Coordinated Universal Time)');
const xmlEsc=s=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function edgeTts(text,voice,rate){return new Promise((resolve,reject)=>{
 let done=false,up=false,buf=Buffer.alloc(0),audio=[],frag=null,fragOp=0,sock;
 const timer=setTimeout(()=>fin(new Error('Edge TTS không phản hồi kịp.')),20000);
 const fin=(e,v)=>{if(done)return;done=true;clearTimeout(timer);try{sock.destroy()}catch{}e?reject(e):resolve(v)};
 const send=(op,data)=>{const d=Buffer.from(data),n=d.length,m=crypto.randomBytes(4);
  const h=n<126?Buffer.from([0x80|op,0x80|n]):Buffer.from([0x80|op,0x80|126,n>>8,n&255]);
  sock.write(Buffer.concat([h,m,d.map((x,i)=>x^m[i&3])]))};
 const id=crypto.randomUUID().replace(/-/g,''),major=EDGE_VER.split('.')[0];
 const p=Math.max(-50,Math.min(50,Math.round(((+rate||1)-1)*100))),rt=(p>=0?'+':'')+p+'%';
 const path=`/tts/cognitiveservices/websocket/v1?Ocp-Apim-Subscription-Key=${EDGE_TOKEN}&ConnectionId=${id}&Sec-MS-GEC=${edgeGec()}&Sec-MS-GEC-Version=1-${EDGE_VER}`;   // từ 10/2026 Microsoft chuyển sang host mới; token gửi bằng Ocp-Apim-Subscription-Key
 const start=()=>{
  send(1,`X-Timestamp:${jsDate()}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`);
  send(1,`X-RequestId:${id}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${jsDate()}Z\r\nPath:ssml\r\n\r\n<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'><voice name='${voice}'><prosody pitch='+0Hz' rate='${rt}' volume='+0%'>${xmlEsc(text)}</prosody></voice></speak>`)};
 const frames=()=>{for(;;){
  if(buf.length<2)return;const op=buf[0]&15,fn=buf[0]&128;let len=buf[1]&127,off=2;
  if(len===126){if(buf.length<4)return;len=buf.readUInt16BE(2);off=4}else if(len===127){if(buf.length<10)return;len=Number(buf.readBigUInt64BE(2));off=10}
  if(buf.length<off+len)return;const pl=buf.subarray(off,off+len);buf=buf.subarray(off+len);
  if(op>=8){if(op===8)return fin(new Error('Edge TTS đóng kết nối sớm.'));if(op===9)send(10,pl);continue}
  let o=op,d=pl;
  if(op===0){if(!frag)continue;frag.push(pl);if(!fn)continue;d=Buffer.concat(frag);o=fragOp;frag=null}else if(!fn){frag=[pl];fragOp=op;continue}
  if(o===1){if(/Path:turn\.end/.test(d.toString('utf8'))){const a=Buffer.concat(audio);return a.length?fin(null,a):fin(new Error('Edge TTS không trả về âm thanh.'))}}
  else if(o===2&&d.length>2){const hl=d.readUInt16BE(0);if(/Path:audio/.test(d.subarray(2,2+hl).toString('utf8'))){const x=d.subarray(2+hl);if(x.length)audio.push(x)}}}};
 sock=tls.connect({host:EDGE_HOST,port:443,servername:EDGE_HOST},()=>sock.write(['GET '+path+' HTTP/1.1','Host: '+EDGE_HOST,'Connection: Upgrade','Upgrade: websocket','Sec-WebSocket-Version: 13','Sec-WebSocket-Key: '+crypto.randomBytes(16).toString('base64'),'Origin: chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold','Pragma: no-cache','Cache-Control: no-cache',`User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36 Edg/${major}.0.0.0`,'Accept-Language: en-US,en;q=0.9','Cookie: muid='+crypto.randomBytes(16).toString('hex').toUpperCase()+';','',''].join('\r\n')));
 sock.on('data',c=>{buf=Buffer.concat([buf,c]);
  if(!up){const i=buf.indexOf('\r\n\r\n');if(i<0)return;const head=buf.subarray(0,i).toString('latin1');buf=buf.subarray(i+4);
   if(!/^HTTP\/1\.1 101/.test(head)){const st=(head.match(/^HTTP\/1\.1 (\d+)/)||[])[1],dt=(head.match(/^date:\s*(.+)$/im)||[])[1],e=new Error('Edge TTS từ chối kết nối (HTTP '+st+(st==='429'?', bị giới hạn tần suất, thử lại sau':'')+').');
    if(st==='403'&&dt&&!isNaN(Date.parse(dt))){EDGE_SKEW=Math.round((Date.parse(dt)-Date.now())/1000);e.skew=true}return fin(e)}
   up=true;start()}
  frames()});
 sock.on('error',e=>fin(new Error('Edge TTS lỗi mạng: '+e.message)));
 sock.on('close',()=>fin(new Error('Edge TTS ngắt kết nối.')));
})}
const edgeTtsRetry=async(t,v,r)=>{try{return await edgeTts(t,v,r)}catch(e){if(e.skew)return await edgeTts(t,v,r);throw e}};
http.createServer((req,res)=>{
  if(req.method==='POST'&&req.url==='/api/tts'){
   const jr=(c,o)=>{if(res.headersSent)return res.end();res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
   if(limited(req)||globalLimited())return jr(429,{error:'Bạn thao tác hơi nhanh, đợi một chút rồi thử lại.'});
   req.setEncoding('utf8');let tb='',tbig=false;req.on('data',c=>{if(tbig)return;tb+=c;if(tb.length>3000){tbig=true;jr(413,{error:'Yêu cầu quá dài'})}});
   req.on('end',async()=>{if(tbig)return;try{
    let b;try{b=JSON.parse(tb||'{}')}catch{return jr(400,{error:'Dữ liệu gửi lên không hợp lệ'})}
    const text=String((b&&b.text)||'').trim().slice(0,600),voice=TTS_VOICES.includes(b&&b.voice)?b.voice:'Kore',ev=edgeVoice(b&&b.voice);let edgeErr='';
    if(!text)return jr(400,{error:'Thiếu văn bản'});
    if(ev){try{const mp3=await edgeTtsRetry(text,ev,b.rate);return jr(200,{audio:mp3.toString('base64'),mime:'audio/mpeg'})}catch(e){console.log('Edge TTS lỗi:',e.message);if(!KEY)throw e;edgeErr=e.message}}   // Edge lỗi thì tự chuyển sang Gemini nếu có khóa
    if(!KEY)return jr(500,{error:'Thiếu biến GEMINI_API_KEY trên Render.'});
    jr(200,{audio:await ttsGem(text,voice,b.rate),...(ev?{fallback:true,edgeError:edgeErr}:{})})}catch(e){jr(Number.isInteger(e.code)?e.code:500,{error:e.message||'Lỗi máy chủ'})}});
   return}
 if(req.method==='POST'&&(req.url==='/api/ai'||req.url==='/api/stream'||req.url==='/api/live'||req.url==='/api/vision'||req.url==='/api/audio')){
  if(limited(req)||globalLimited()){res.writeHead(429,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'Bạn thao tác hơi nhanh, đợi một chút rồi thử lại.'}))}
  const MAX=req.url==='/api/vision'?1.6e6:req.url==='/api/audio'?3e6:20000;
  req.setEncoding('utf8');let body='',big=false;req.on('data',c=>{if(big)return;body+=c;if(body.length>MAX){big=true;res.writeHead(413,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Yêu cầu quá dài'}))}});
  req.on('end',async()=>{if(big)return;const send=(c,o)=>{if(res.headersSent)return res.end();res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
   try{if(!KEY)return send(500,{error:'Thiếu biến GEMINI_API_KEY trên Render.'});
    let b;try{b=JSON.parse(body||'{}')}catch{return send(400,{error:'Dữ liệu gửi lên không hợp lệ'})}
    if(!b||typeof b!=='object'||!(b.task==='live'||b.task==='voice'||b.task==='rfaudio'||b.task==='stt'||Object.prototype.hasOwnProperty.call(P,b.task)))return send(400,{error:'Yêu cầu không hợp lệ'});
    if((req.url==='/api/vision')!==(b.task==='picfb')||(req.url==='/api/audio')!==(b.task==='pronfb'||b.task==='rfaudio'||b.task==='stt'||b.task==='voice'))return send(400,{error:'Yêu cầu không hợp lệ'});
    b.question=String(b.question||'').slice(0,500);b.line=String(b.line||'').slice(0,200);b.context=String(b.context||'').slice(0,700);b.lines=(Array.isArray(b.lines)?b.lines:[]).slice(0,40).map(x=>String(x).slice(0,120));b.qa=(Array.isArray(b.qa)?b.qa:[]).slice(-6).map(x=>({q:String((x&&x.q)||'').slice(0,300),a:String((x&&x.a)||'').slice(0,400)}));b.grammar=String(b.grammar||'').slice(0,300);b.focus=String(b.focus||'').slice(0,300);b.level=Math.min(9,Math.max(1,+b.level||2));b.desc=String(b.desc||'').slice(0,1500);
    b.partner=String(b.partner||'').slice(0,100);{const c=k=>String((b.cp&&b.cp[k])||'').slice(0,100);b.cp=b.cp&&typeof b.cp==='object'?{mood:c('mood'),smallThing:c('smallThing'),opinion:c('opinion'),quirk:c('quirk'),trait:c('trait')}:null}b.zh=String(b.zh||'').slice(0,300);
    b.topic=String(b.topic||'').slice(0,100);b.text=String(b.text||'').slice(0,600);b.words=(Array.isArray(b.words)?b.words:[]).slice(0,5).map(x=>String(x).slice(0,20));b.prev=(Array.isArray(b.prev)?b.prev:[]).slice(-30).map(x=>String(x).slice(0,20));b.sentences=(Array.isArray(b.sentences)?b.sentences:[]).slice(0,5).map(x=>String(x||'').slice(0,200));while(b.sentences.length<5)b.sentences.push('');b.seed=THEMES[Math.floor(Math.random()*THEMES.length)];
    b.ans=(Array.isArray(b.ans)?b.ans:[]).slice(0,4).map(x=>({q:String((x&&x.q)||'').slice(0,200),a:String((x&&x.a)||'').slice(0,500)}));b.talk={q:String((b.talk&&b.talk.q)||'').slice(0,300),a:String((b.talk&&b.talk.a)||'').slice(0,1200)};b.theme=pickTheme(b.level,b.prev);b.note=String(b.note||'').slice(0,1500);
    b.first=b.first==='me'?'me':'ai';b.kind=b.kind==='qa'?'qa':'tr';b.themes=(Array.isArray(b.themes)?b.themes:[]).slice(0,2).map(x=>String(x).slice(0,80));
    {const cut=(v,n)=>String(v||'').slice(0,n);b.items=(Array.isArray(b.items)?b.items:[]).slice(0,32).map(x=>({dir:['vz','zv','qa'].includes(x&&x.dir)?x.dir:'vz',q:cut(x&&x.q,150),ref:cut(x&&x.ref,150),said:cut(x&&x.said,200),voice:!!(x&&x.voice),...(x&&x.type?{type:cut(x.type,20)}:{}),...(x&&x.why?{why:cut(x.why,100)}:{}),...(x&&x.focus?{focus:cut(x.focus,80)}:{})}))}
    b.history=(Array.isArray(b.history)?b.history:[]).slice(-30).map(x=>({role:x&&x.role==='me'?'me':'npc',zh:String((x&&x.zh)||'').slice(0,300)}));
    if(req.url==='/api/live'){if(b.task!=='live')return send(400,{error:'Yêu cầu không hợp lệ'});
     if(b.first==='me'&&!b.history.length)return send(400,{error:'Bạn nói trước: hãy gửi câu của bạn rồi AI mới đáp.'});
     const ac=new AbortController();res.on('close',()=>{if(!res.writableEnded)ac.abort()});const r=await liveGem(liveReq(b),ac.signal);return send(200,{text:r.text,model:r.model,ms:r.ms})}
    if(req.url==='/api/stream'){if(b.task!=='chat')return send(400,{error:'Yêu cầu không hợp lệ'});   // đường cũ: giữ cho giao diện cũ, nhưng dùng logic mới
     const ac=new AbortController();res.on('close',()=>{if(!res.writableEnded)ac.abort()});const r=await liveGem(liveReq(b),ac.signal);res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});return res.end(r.text)}
    const T=b.task;
    if(T==='picfb'&&!b.text.trim())return send(400,{error:'Hãy miêu tả bức tranh trước.'});
    if(T==='wordscheck'&&(b.words.length<5||!b.sentences.some(x=>x.trim())))return send(400,{error:'Hãy đặt ít nhất một câu.'});
    if(T==='testcheck'&&!b.ans.some(x=>x.a.trim())&&!b.talk.a.trim())return send(400,{error:'Hãy trả lời ít nhất một phần.'});
    if(T==='structgen'&&!b.focus.trim())return send(400,{error:'Hãy chọn một cấu trúc trước.'});
    if(T==='structcheck'&&(!b.focus.trim()||!b.ans.some(x=>x.a.trim())))return send(400,{error:'Hãy đặt ít nhất một câu.'});
    if(T==='rfgen'&&!b.themes.length)return send(400,{error:'Yêu cầu không hợp lệ'});
    if(['rfcheck','rfmark','rfsum','rfdrill','rfaudio'].includes(T)&&!b.items.length)return send(400,{error:'Không có câu nào để xử lý.'});
    let imgs=[];
    if(T==='picfb'){const m=String(b.imgMime||''),d=String(b.imgData||'');if(!/^image\/(jpeg|png|webp)$/.test(m)||d.length<100||d.length>1.5e6||!/^[A-Za-z0-9+/]+={0,2}$/.test(d))return send(400,{error:'Ảnh không hợp lệ hoặc quá lớn, hãy chọn ảnh khác.'});imgs=[{inlineData:{mimeType:m,data:d}}]}
    if(T==='pronfb'||T==='rfaudio'||T==='stt'||T==='voice'){const m=String(b.audMime||'').split(';')[0].trim().toLowerCase(),d=String(b.audData||'');if(!AUDIO_OK.test(m)||d.length<200||d.length>2.8e6||!/^[A-Za-z0-9+/]+={0,2}$/.test(d))return send(400,{error:'Bản ghi âm không hợp lệ hoặc quá dài (tối đa khoảng 60 giây), hãy ghi lại.'});imgs=[{inlineData:{mimeType:m,data:d}}]}
    if(T==='voice'){const ac=new AbortController();res.on('close',()=>{if(!res.writableEnded)ac.abort()});const r=await liveGem(liveReq(b,imgs[0]),ac.signal);return send(200,r.heard===false?{heard:false,text:'',said:'',ms:r.ms}:{heard:true,said:r.said,text:r.text,model:r.model,ms:r.ms})}   // nghe + hiểu + đáp trong MỘT lần gọi Gemini
    if(T==='pronfb')return send(200,await pronGem(b,imgs[0]));
    if(T==='rfaudio')return send(200,await rfHear(b,imgs[0]));
    if(T==='stt')return send(200,await sttGem(imgs[0]));
    const out=await gem(P[T](b),T==='pronfb'?AM:T==='notes'||T==='words'||T==='rfgen'||T==='rfcheck'?CHATM:T==='rfmark'||T==='rfsum'||T==='rfdrill'?FBM:T==='feedback'||T==='picfb'||T==='wordscheck'||T==='testcheck'||T==='structcheck'?FBM:T==='scenario'?SCM:MODELS,{feedback:1200,picfb:2000,pronfb:3000,wordscheck:1200,words:400,testgen:1800,testcheck:2600,structgen:800,structcheck:2000,rfgen:4000,rfcheck:700,rfmark:3500,rfsum:3500,rfdrill:4000}[T]||0,imgs,T==='pronfb'?{schema:PRON_SCHEMA,temp:0.2,timeout:40000,total:60000}:T==='rfcheck'?{temp:0.1,timeout:9000,total:16000}:T==='rfmark'?{temp:0.1,timeout:30000}:T==='rfsum'||T==='rfdrill'?{temp:0.5,timeout:35000,total:65000}:T==='scenario'?{temp:1,tl:(process.env.GEMINI_SCENARIO_THINKING||'high').trim().toLowerCase(),timeout:55000,total:70000}:{});
    if(T.startsWith('rf'))rfFix(T,out,b);
    if(T==='pronfb'&&(typeof out.heard!=='string'||typeof out.score!=='number'))throw new Error('AI chấm phát âm chưa đúng định dạng, thử lại.');
    if(T==='words'){if(!Array.isArray(out.words)||out.words.length<5||out.words.some(w=>!w||!w.zh))throw new Error('AI chọn từ chưa đúng định dạng, thử lại.');out.words=out.words.slice(0,5)}
    if(T==='testgen'){const p1=out&&out.part1,ok=p1&&Array.isArray(p1.items)&&p1.items.length&&p1.items.every(x=>x&&x.zh)&&Array.isArray(out.part2)&&out.part2.length&&out.part2.every(x=>x&&x.zh)&&out.part3&&out.part3.zh;if(!ok)throw new Error('AI soạn đề chưa đúng định dạng, thử lại.');p1.mode=b.level>=5?'read':'repeat';p1.items=p1.items.slice(0,5);out.part2=out.part2.slice(0,4);out.theme=b.theme}
    if(T==='structgen'){const ok=out&&Array.isArray(out.items)&&out.items.length&&out.items.every(x=>x&&x.vi);if(!ok)throw new Error('AI chưa ra đúng định dạng câu, thử lại.');out.items=out.items.slice(0,3).map(x=>({vi:String(x.vi).slice(0,200),hint:String(x.hint||'').slice(0,120)}))}
    if(b.task==='scenario'){if(Array.isArray(out.dialogue)){const D=out.dialogue,R=x=>x&&x.role;while(D.length&&R(D[0])==='me')D.shift();while(D.length>1&&R(D[D.length-1])==='me')D.pop()}if(out.persona&&typeof out.persona==='object'){const p=out.persona,c=k=>String(p[k]||'').slice(0,100);out.cp={mood:c('mood'),smallThing:c('smallThing'),opinion:c('opinion'),quirk:c('quirk'),trait:c('trait')}}delete out.beats;delete out.persona}
    if(b.task==='scenario'&&(!Array.isArray(out.dialogue)||out.dialogue.length<2||out.dialogue.some(d=>!d||!d.zh)))throw new Error('AI tạo bài chưa đúng định dạng, thử lại.');
    send(200,out);
   }catch(e){send(Number.isInteger(e.code)?e.code:500,{error:e.message||'Lỗi máy chủ'})}});
  return;}
if(req.method==='GET'&&req.url.split('?')[0]==='/api/edge-test'){(async()=>{if(limited(req)){res.writeHead(429);return res.end('slow down')}
  const v=edgeVoice(new URL(req.url,'http://x').searchParams.get('voice')||'Xiaoxiao')||EDGE_VOICES.Xiaoxiao;let o;
  try{const t0=Date.now(),a=await edgeTtsRetry('你好，我是小晓。',v,1);o={ok:true,voice:v,bytes:a.length,ms:Date.now()-t0,clockSkewSec:EDGE_SKEW}}catch(e){o={ok:false,voice:v,error:e.message,clockSkewSec:EDGE_SKEW,version:EDGE_VER}}
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(o,null,1))})();return}
if(req.method==='GET'&&req.url==='/api/status'&&process.env.ENABLE_STATUS==='1'){(async()=>{if(limited(req)){res.writeHead(429);return res.end('slow down')}
  const o={geminiKeys:KEYS.length,geminiCheck:await Promise.all(KEYS.map(async k=>{try{const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',{headers:{'x-goog-api-key':k},signal:AbortSignal.timeout(10000)});return{key:'…'+k.slice(-4),length:k.length,status:r.status,ok:r.ok}}catch(e){return{key:'…'+k.slice(-4),error:e.message}}})),model:MODEL};
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(o,null,1))})();return}
 if(req.url==='/api/health'){res.end('ok');return}
 if(req.url==='/api/models'&&process.env.ENABLE_MODELS==='1'){(async()=>{try{const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',{headers:{'x-goog-api-key':KEYS[ki]||''}});const j=await r.json();res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(r.ok?{current:MODEL,usable:(j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/',''))}:j,null,1))}catch(e){res.end(String(e))}})();return}
 const p0=req.url.split('?')[0];if(p0!=='/'&&p0!=='/index.html'){res.writeHead(404);res.end('not found');return}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(fs.readFileSync(path.join(__dirname,'index.html')));
}).listen(PORT,()=>console.log('http://localhost:'+PORT));
