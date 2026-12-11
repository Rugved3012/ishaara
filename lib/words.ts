// A small word list for fingerspelling suggestions, roughly in order of how common
// each word is. Includes everyday words and names that come up often in India.
const RAW = `
the and you that was for are with his they this have from one had word but not what all were when your can said
there use each which she how their will other about out many then them these some her would make like him into time
has look two more write see number way could people than first water been call who its now find long down day did get
come made may part yes no hi hello bye ok okay please thank thanks sorry help stop wait go home name my me we is it in
on at to of a an i am be do so up if or by as he us our off yes good bad new old big small hot cold fast slow
eat drink food tea chai milk rice roti dal sabzi bread fruit apple mango banana sugar salt
mother father mom dad mummy papa amma appa sister brother friend family baby child son daughter wife husband
school college class teacher student book pen paper exam test study learn sign deaf hear hearing
doctor hospital medicine pain sick fever police fire danger emergency safe water toilet
bus train auto taxi metro station road left right near far here there where why what when who how which
money rupee price shop market buy sell pay cash card phone call message number
morning night today tomorrow yesterday week month year time hour minute late early now soon
monday tuesday wednesday thursday friday saturday sunday
red blue green yellow black white orange pink
happy sad angry tired love like want need know think feel see hear speak say tell ask give take bring open close
work job office meet visit live stay come go run walk sit stand sleep wake play read write draw
india bharat delhi mumbai pune bengaluru bangalore chennai kolkata hyderabad jaipur lucknow nagpur goa kerala
namaste dhanyavad shukriya haan nahi accha theek chalo bhai didi ji
diwali holi eid christmas puja festival birthday party wedding
nikita rugved ishaara isl
`;

export const WORDS: string[] = [...new Set(RAW.split(/\s+/).filter(Boolean).map((w) => w.toUpperCase()))];
