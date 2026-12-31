export const games = [
 ['memory-flip','Memory Flip','Turn over cards and find the matching pairs.','Turn over two cards at a time. Find all the matching pairs.',4,'You practise remembering what you saw and where you saw it, like recalling where you left your keys.'],
 ['whats-missing','What’s Missing?','Take a look at a few objects, then spot what’s missing.','Study the objects, then choose the one that disappears.',3,'You practise noticing what’s missing, like checking that you’ve packed everything before leaving home.'],
 ['shopping-basket','Shopping Basket','Remember the items on a shopping list.','Remember the list, then pick the same groceries. Tap again to remove an item.',3,'You practise keeping a short list in mind while you look for each item on a busy shelf.'],
 ['memory-grid','Memory Grid','Remember a pattern and recreate it on the grid.','Remember the marked squares, then tap them to recreate the pattern.',3,'You practise remembering positions, like picturing where you parked in a row of cars.'],
 ['colour-confusion','Colour Confusion','Choose the ink colour while ignoring the word.','Choose the ink colour, or count the words in colour-free mode.',2,'You practise focusing on one detail while ignoring distractions, like finding your train number on a busy display.'],
 ['spot-the-difference','Spot the Difference','Discover small changes between two scenes.','Tap each difference in either picture or choose its name below.',3,'You practise comparing details side by side, like spotting a changed time on an appointment card.'],
 ['find-the-connection','Find the Connection','Look for a theme linking the clues.','Read the three clues and choose what links them.',3,'You practise linking ideas. Grouping items by what they have in common can give you clues to remember them later.'],
 ['pattern-detective','Pattern Detective','Discover what comes next in a sequence.','Look at the pattern and choose what comes next.',4,'You practise spotting a rule and using it to work out what comes next, like planning around a repeating shift schedule.'],
 ['word-shuffle','Word Shuffle','Unscramble the letters to solve each clue.','Tap the letters in order to spell the word that fits the clue.',3,'You practise using clues to find a word, much like describing an object when its name slips your mind.'],
 ['picture-swap','Picture Swap','Swap illustrated tiles to piece the picture together.','Tap two tiles to swap them until the picture matches the original.',4,'You practise picturing how pieces fit together, like planning how to pack a suitcase before moving things around.'],
 ['number-rush','Number Rush','Chase the next number across a shuffled board.','Tap the numbers shown. Count up, count down, then find the even numbers.',3,'You practise switching between rules, like sorting bills by date and then by amount.'],
 ['mystery-room','The Mystery Room','Follow the clues to unlock a room.','Solve four clues, then enter the digits in order to unlock the door.',4,'You practise breaking a problem into steps and keeping them in order, like following a new recipe.']
].map(([id,title,description,instructions,minutes,benefit])=>({id,title,description,instructions,minutes,benefit}))
export const levels=['Easy','Medium','Advanced']
export const inks={Red:'#b52929',Blue:'#194cba',Green:'#137044',Purple:'#7c299f'}
export const groceries=['Rice','Milk','Bread','Eggs','Apples','Tea','Carrots','Lemons','Yogurt','Beans','Tomatoes','Onions','Bananas','Oats','Spinach','Coffee','Almonds','Peas']
export const objects=['Mug', 'Laptop', 'Journal', 'Radio', 'Tulips', 'Reader', 'Chalkboard', 'Camera', 'Teapot', 'Books', 'Cupcake', 'Pencils', 'Plant', 'Clock', 'Window', 'Bicycle', ...groceries, 'Honey', 'Strawberries']
export const landmarks=[
  ['Sun',50,34,'Look at the shape of the sun.','whole sun','crescent sun'],
  ['Birds',148,33,'Count the birds in the sky.','two birds','three birds'],
  ['Cloud',251,33,'Check above the mountains.','one cloud','clear sky'],
  ['Tree',325,90,'Compare the treetops.','round tree','pine tree'],
  ['Cabin',70,106,'Look at the cabin windows.','one window','two windows'],
  ['Boat',185,132,'Check the little boat.','one sail','two sails'],
  ['Reeds',276,153,'Count the reed heads.','two reeds','three reeds']
]

// Each level contains clues, answer, alternatives, hint and explanation.
export const connections=[
 [
  [['Sunrise','Alarm clock','Breakfast'],'Morning routine',['Lunch break','Bedtime','Dinner party'],'Think of the start of a day.','An alarm wakes you around sunrise, and breakfast starts your day.'],
  [['Boarding pass','Runway','Departure gate'],'Airport',['Train station','Hotel','Bus stop'],'Where would you board a plane?','You show your boarding pass at the gate before the plane takes off from the runway.'],
  [['Soil','Seeds','Watering can'],'Gardening',['Painting','Baking','Knitting'],'What helps a plant grow?','You sow seeds in soil and water them as they grow.'],
  [['Flour','Oven','Cake tin'],'Baking',['Making tea','Setting the table','Washing dishes'],'Think of a birthday treat.','Flour goes into batter, which bakes in a cake tin in the oven.'],
  [['Librarian','Bookshelves','Borrowing card'],'Library',['Bookshop','Museum','Post office'],'You can take a book home and return it.','A librarian can use your card to lend you a book from the shelves.'],
  [['Tide','Seashells','Sandcastle'],'Beach',['Mountain','Desert','Forest'],'Think of a walk beside the sea.','The tide brings shells onto the sand where you can build a sandcastle.']
 ],
 [
  [['Spool','Needle','Hem'],'Sewing',['Weaving','Drawing','Woodwork'],'Think about shortening trousers.','You thread a needle from a spool to stitch a hem.'],
  [['Interval','Curtain call','Stage lights'],'Theatre',['Art gallery','Football match','Radio show'],'Think of a live performance.','A play may pause for an interval and end with the cast taking a bow under the lights.'],
  [['Platform','Sleeper coach','Tracks'],'Rail journey',['Sea voyage','Road trip','Flight'],'Which journey has a berth and rails?','You board a sleeper coach from a platform and travel along railway tracks.'],
  [['Lens','Shutter','Exposure'],'Photography',['Astronomy','Reading','Film editing'],'Think about capturing a moment.','A camera lens focuses light and the shutter helps control exposure.'],
  [['Stamp','Envelope','Postmark'],'Sending a letter',['Wrapping a gift','Paying by card','Placing a call'],'Think of a handwritten message.','A stamped envelope receives a postmark as it travels through the mail.'],
  [['Whistle','Referee','Goalpost'],'Football match',['Swimming race','Chess match','Tennis match'],'Which sport has a goalkeeper?','The referee uses a whistle to manage play as teams aim between the goalposts.']
 ],
 [
  [['Piano','Map','Lock'],'Keys',['Strings','Routes','Codes'],'One word can open a door or explain symbols.','A piano has keys, a map has a key, and a key opens a lock.'],
  [['River','Savings','Aircraft turn'],'Bank',['Current','Interest','Channel'],'Think of the land beside a river.','A river has a bank, savings can sit in a bank, and a plane can bank as it turns.'],
  [['Tree','Family history','Company office'],'Branch',['Root','Leaf','Desk'],'Think of something growing out from a centre.','A tree and a family tree have branches, and a company can open a branch office.'],
  [['Needle','Storm','Potato'],'Eye',['Point','Skin','Spiral'],'Think of a quiet centre during a cyclone.','Thread passes through the eye of a needle, a cyclone has an eye, and potatoes sprout from eyes.'],
  [['Clock','Cube','Playing card'],'Face',['Cover','Page','Hand'],'Think of the front of a clock and a type of card.','A clock has a face, a cube has six faces, and kings and queens are face cards.'],
  [['Computer','Oak tree','Family history'],'Roots',['Screens','Seeds','Flowers'],'Think of the starting point of a file system.','A computer file system can have a root directory, an oak grows roots, and ancestors are family roots.']
 ]
]

export const sceneDetails=[
  ['Lakeside morning',landmarks],
  ['Tea at home',[
    ['Clock',49,41,'Look at the clock hands.','three o’clock','nine o’clock'],
    ['Frame',139,40,'Compare the framed prints.','circle','diamond'],
    ['Window',231,42,'Count the window panes.','four panes','two panes'],
    ['Lamp',316,45,'Compare the lampshades.','plain shade','striped shade'],
    ['Plant',62,124,'Look for a flower.','leaves only','one flower'],
    ['Cup',176,137,'Which way does the handle face?','handle on right','handle on left'],
    ['Books',287,135,'Count the books.','two books','three books']
  ]],
  ['A day by the sea',[
    ['Kite',48,35,'Check the kite design.','solid kite','kite with a spot'],
    ['Clouds',152,37,'Count the clouds.','one cloud','two clouds'],
    ['Sun',240,39,'Check the rays around the sun.','plain sun','sun with rays'],
    ['Beacon',321,55,'Compare the lighthouse roof.','bare roof','flag on roof'],
    ['Parasol',60,117,'Compare the parasol panels.','plain canopy','striped canopy'],
    ['Ball',166,145,'Look at the beach ball.','one stripe','two stripes'],
    ['Bucket',269,141,'Check inside the bucket.','empty bucket','spade inside']
  ]],
  ['City after dark',[
    ['Moon',40,37,'Compare the moon shapes.','full moon','crescent moon'],
    ['Stars',131,33,'Count the large stars.','two stars','three stars'],
    ['Tower',218,53,'Check the top of the tower.','one antenna','two antennas'],
    ['Sign',310,55,'Look at the rooftop sign.','star sign','round sign'],
    ['Balcony',60,122,'Look along the balcony rail.','empty balcony','plant on balcony'],
    ['Awning',162,124,'Compare the shop entrance.','plain awning','striped awning'],
    ['Taxi',277,143,'Look on the car roof.','roof sign','no roof sign']
  ]]
]

// Sequence, answer, distractors, hint and explanation.
export const sequences=[
 [
  ['3 6 9 12','15',['13','16','18'],'Compare the gaps.','Add 3 each time. After 12 comes 15.'],
  ['A B B A B B','A',['B','C','D'],'Look for a repeating group of three.','A, B, B repeats. The next group starts with A.'],
  ['20 18 16 14','12',['10','13','15'],'Count backwards in even steps.','Subtract 2 each time. 14 minus 2 is 12.'],
  ['Mon Tue Wed Thu','Fri',['Sat','Sun','Mon'],'Think of a calendar.','These are consecutive days. Friday follows Thursday.'],
  ['1 2 4 8','16',['10','12','14'],'How many copies of the previous number make the next?','Double each number. Twice 8 is 16.']
 ],
 [
  ['1 4 9 16','25',['20','24','36'],'Try multiplying each position by itself.','These are squares. The fifth number is 5 × 5, or 25.'],
  ['2 5 9 14 20','27',['24','26','28'],'The gaps grow by one.','Add 3, 4, 5, 6 and then 7. That gives 27.'],
  ['A C E G','I',['H','J','K'],'Think of the letters you skip.','Skip one letter each time. Skip H to reach I.'],
  ['2 3 6 7 14','15',['16','21','28'],'Alternate two operations.','Add 1, then double. After doubling 7, add 1 to 14.'],
  ['30 27 23 18','12',['13','14','15'],'Compare successive decreases.','Subtract 3, 4, 5, then 6. That leaves 12.']
 ],
 [
  ['2 3 5 8 13','21',['18','20','26'],'Use the last two numbers together.','Each number is the sum of the previous two. 8 plus 13 is 21.'],
  ['3 7 15 31','63',['47','61','62'],'Double, then make a small adjustment.','Double each number and add 1. Twice 31 plus 1 is 63.'],
  ['4 20 7 18 10 16','13',['12','14','19'],'Read every other number.','The odd positions increase by 3. The even ones decrease by 2. After 10 in the odd positions comes 13.'],
  ['A B D G K','P',['L','O','Q'],'Count the jumps through the alphabet.','Move forward 1, 2, 3, 4 and then 5 letters. Five after K is P.'],
  ['1 2 6 24','120',['48','72','96'],'The multiplier changes each time.','Multiply by 2, then 3, then 4. Next, 24 times 5 is 120.']
 ]
]
export const wordBank=[
 [['MOON','It lights the night and changes shape.'],['RAIN','It falls from clouds.'],['LEAF','A green part of a tree.'],['BOOK','A story between two covers.'],['KITE','Fly it on a string.'],['STAR','A point of light in the night sky.'],['PEAR','A fruit with a narrow top and round base.']],
 [['CANDLE','It gives light as its wax melts.'],['BRIDGE','It takes you across a river.'],['GARDEN','A place to grow herbs and flowers.'],['PILLOW','Rest your head on it at night.'],['BASKET','A woven container with a handle.'],['MIRROR','It shows your reflection.'],['ISLAND','Land surrounded by water.']],
 [['UMBRELLA','Open it to stay dry.'],['WATERFALL','A river tumbling over a cliff.'],['TELESCOPE','It brings distant stars into view.'],['PINEAPPLE','A tropical fruit with a spiky crown.'],['BUTTERFLY','It emerges from a chrysalis.'],['COMPASS','Its needle points north.'],['RAINBOW','An arch of colours after a shower.']]
]
export const rooms=[
 ['The garden studio',[
  ['On the windowsill','How many leaves are on the windowsill?','4',['2','3','5'],'Count only the pointed leaves.','Four leaves are tucked between the flowers.','leaf flower leaf leaf flower leaf'],
  ['A note in the drawer','Unscramble N E V E S. Which number is it?','7',['3','5','9'],'The word starts with S.','S E V E N spells seven.'],
  ['The tiled floor','Which digit follows 2, 4, 6?','8',['5','7','9'],'The gaps are equal.','Add two each time to reach eight.'],
  ['Three keys','Key 1 is brass. Key 2 is silver. Key 3 is iron. The lock needs neither brass nor iron. Which key fits?','2',['1','3','None'],'Cross out brass and iron.','The silver key is number 2.']
 ]],
 ['The midnight library',[
  ['The stained glass','How many stars are in the glass?','3',['2','4','6'],'Ignore the moons.','There are three stars among the moons.','moon star star moon star moon'],
  ['Inside a book','Unscramble H T G I E. Which number is it?','8',['3','5','7'],'Start with E and end with T.','E I G H T spells eight.'],
  ['The shelf labels','What follows 9, 7, 5, 3?','1',['2','4','0'],'Count down in equal steps.','Subtract two to reach one.'],
  ['The last drawer','The final digit is even, greater than 4 and less than 8. Which digit is it?','6',['5','7','8'],'Only one even number sits between 4 and 8.','Six is the only number that fits all three clues.']
 ]]
]

// Perfect streaks earn 10 for the first action, then 12. Number Rush
// resets its streak at the start of each of its three boards.
export function perfectScore(id,level){
  const streak=n=>12*n-2
  switch(id){
    case 'memory-flip':return streak(4+2*level)
    case 'spot-the-difference':return streak(3+level)
    case 'number-rush':return 3*streak((3+level)**2)
    case 'colour-confusion':return streak(6)
    case 'mystery-room':return streak(5)
    default:return streak(3)
  }
}
export function score100(id,level,raw){
  return Math.min(100,Math.round(100*raw/perfectScore(id,level)))
}

// Public weekly resources. Set video to the corresponding HTTPS lesson page.
export const lessons = [
  {title:'Remember the details',theme:'Memory in practice',intro:'Practise remembering a name, a plan or where you left your keys. Start with one detail that matters to you.',affirmation:'I give myself time to remember, one detail at a time.',
    videoDescriptions:[
      'Ever walked into a room and forgotten why? Explore why everyday details slip your mind.',
      'Explore simple ways to remember names, everyday tasks and the things you need.'
    ],
    videoTitles:['Why Do I Keep Forgetting?', 'Simple Tricks to Remember More'],
    affirmations:[
      [
        'I can be kind to myself when I forget. I can pause and retrace my steps.',
        'I can give myself a moment to remember what I came here to do.',
        'One forgotten detail doesn’t define me.',
        'When my thoughts wander, I can gently bring them back to the task at hand.',
        'I can ask for a reminder without feeling embarrassed.',
        'I can slow down and finish one thought before moving to the next.'
      ],[
        'I can give my keys a regular home so I know where to find them.',
        'I can connect a new name to something familiar.',
        'I can use a short list to free my mind for what matters now.',
        'I can picture what I need to do and where I’ll do it.',
        'I can group things together to make a long list easier to remember.',
        'I can say an important detail aloud to help it stick.'
      ]
    ],
    videos: ['', ''],tasks:[
    'Read these words twice, then cover them. Mango, lamp, key, scarf, river.',
    'Draw a familiar room and label three things you usually keep there.',
    'Without looking back, write down the five words. What helped you remember?']},
  {title:'Organise and recall',theme:'Making choices with confidence',intro:'When you have a choice to make, pause and ask yourself what feels right for your health and your day.',affirmation:'I can pause, weigh my options and trust my choice.',
    videos: ['', ''],tasks:[
    'Group these groceries into pairs that make sense to you. Rice, milk, apples, oats, curd, pears.',
    'Draw a grid with three rows and three columns. Put a star at the centre and a circle at the top left.',
    'Cover your work. Draw the grid again and list the grocery pairs from memory.']},
  {title:'Spot small changes',theme:'Small habits that last',intro:'Choose a small habit and pair it with something you already do, like making your morning tea.',affirmation:'I can start small and begin again tomorrow.',
    videos: ['', ''],tasks:[
    'Compare these lists. Tea, lime, rose, sun, cup. Tea, line, rose, son, cup. Write the words that changed.',
    'Draw a house with two windows, a blue door and a tree. Draw it again with three small changes.',
    'Circle each change. Which detail was hardest to spot?']},
  {title:'Make connections',theme:'Finding calm in busy moments',intro:'Notice where you feel tension. Give yourself a moment to breathe and explore what helps you unwind.',affirmation:'I can take a quiet moment for myself, even on a busy day.',
    videos: ['', ''],tasks:[
    'What links a needle, a button and thread? Add a fourth related object.',
    'Continue each pattern by two steps. 3, 6, 9, 12 … and circle, square, square, circle, square, square …',
    'Write three clues that point to one everyday object. Put the answer on the back.']},
  {title:'Words and pictures',theme:'Getting ready for treatment',intro:'Planning for treatment? Learn how rest, nourishment and gentle movement can fit into your prehabilitation plan.',affirmation:'I can prepare at my own pace and ask for the support I need.',
    videos: ['', ''],tasks:[
    'Unscramble these everyday words. PUC, KOOB, ELBAT.',
    'Draw the three objects in a row. Cover your drawing.',
    'Draw them again with the first and last objects swapped. Check against the first drawing.']},
  {title:'Follow the clues',theme:'Your gynaecological health',intro:'Get to know what’s usual for your body and find the words to talk about changes with your gynaecologist.',affirmation:'I know my body. My questions deserve to be heard.',
    videos: ['', ''],tasks:[
    'Put these numbers in ascending order. 18, 7, 12, 4, 21, 9.',
    'Find the three-digit code. The first digit is 2 + 3. The next is one less. The last is twice the second.',
    'Write three clues for a code of your own. Ask someone to solve it or check it yourself.']}
]
