/**
 * Everyday things people write down, each with the category it belongs to, so that a word that is not here, not in a name
 * they used before and not plain filler is known to be a word that was not understood. Pure word lists.
 */
const LISTS = {
  groceries: `grocery groceries supermarket food foods milk bread eggs egg cheese butter yoghurt yogurt cream fruit fruits vegetable vegetables veg veggies salad potato potatoes onion onions tomato tomatoes carrot carrots apple apples banana bananas orange oranges
    mango mangoes grapes berries strawberries dates nuts rice flour sugar salt oil spices pasta noodles cereal oats beans lentils daal dal meat chicken beef lamb mutton mince fish salmon tuna prawns turkey sausages butcher butchers bakery greengrocer fishmonger
    cornershop tesco aldi lidl sainsbury sainsburys asda morrisons waitrose iceland spar carrefour walmart costco kroger safeway publix lulu migros water juice squash chapati roti naan honey jam pantry provisions ingredients shop weekly halal organic frozen`,
  restaurant: `restaurant restaurants lunch dinner breakfast brunch supper meal meals takeaway takeout takeaways pizza pizzas burger burgers kebab kebabs shawarma sushi curry biryani sandwich sandwiches wrap wraps chips fries canteen cafeteria buffet bbq barbecue
    diner steak ramen tacos tapas falafel wings subway mcdonalds kfc nandos deliveroo ubereats doordash iftar suhoor eating dining foodcourt catering waiter tip tips`,
  coffee: `coffee coffees tea teas latte lattes cappuccino espresso mocha chai cafe costa starbucks americano matcha`,
  snacks: `snack snacks dessert desserts icecream ice cream cake cakes chocolate chocolates sweets candy biscuits cookies crisps popcorn doughnut doughnuts donut donuts bagel bagels croissant croissants muffin pastry pastries waffle waffles soda coke drink drinks smoothie smoothies`,
  fuel: `fuel petrol diesel gasoline gas lpg unleaded charging`,
  taxi: `taxi taxis cab cabs uber lyft minicab rideshare rickshaw auto ride rides`,
  transit: `bus buses train trains tram metro tube underground subway rail railway coach ferry fare fares oyster commute railcard ticket tickets`,
  parking: `parking park toll tolls congestion`,
  flight: `flight flights airline airfare plane airport luggage`,
  car: `car cars van mot tyre tyres tire tires garage mechanic servicing carwash wash exhaust brakes brake battery clutch wipers windscreen bike motorbike motorcycle scooter bicycle helmet vehicle dvla registration towing tow`,
  rent: `rent mortgage lease landlord`,
  electricity: `electricity electric power energy`,
  internet: `internet wifi broadband fibre router`,
  phone: `phone mobile sim airtime recharge topup handset data roaming`,
  utilities: `utilities utility heating council sewage rubbish waste bin bins`,
  insurance: `insurance cover premium takaful`,
  repairs: `repair repairs repaired boiler plumber plumbing electrician roof roofing roofer builder builders handyman decorator painter painting leak fix fixing gutter drain drains fence door window windows carpenter maintenance generator locksmith`,
  supplies: `cleaning detergent soap bleach toilet tissue tissues paper towels towel sponge sponges bulbs bulb batteries foil candle candles hoover vacuum kettle toaster iron pan pans pots plates plate cutlery mugs mug cups cup bowl bowls glass bedding sheets sheet pillow pillows
    duvet blanket curtain curtains rug rugs lamp lamps storage hangers laundry launderette cleaner cleaners maid gardener garden plants plant seeds compost lawnmower tools tool nails screws paint`,
  tax: `tax taxes vat`,
  shopping: `shopping wilko poundland poundstretcher currys bestbuy staples homegoods marshalls wayfair etsy temu aliexpress shopee lazada tokopedia trendyol hepsiburada takealot flipkart bm screwfix toolstation wickes lowes target walmart argos macys homebase bq amazon argos ikea ebay laptop laptops computer tablet ipad iphone headphones earphones charger cable cables tv television camera printer ink monitor keyboard mouse furniture sofa couch table desk chair chairs bed mattress wardrobe shelf shelves cot bookcase fridge freezer microwave
    oven cooker dishwasher washer dryer heater fan appliance appliances electronics gadget watch jewellery jewelry ring necklace bag bags handbag backpack suitcase purse umbrella stationery pens pen notebook notebooks diary umbrellas mirror clock stroller kitchen`,
  clothes: `clothes clarks zara uniqlo nike adidas gap shein asos schuh tkmaxx matalan clothing shirt shirts tshirt tshirts shoe shoes trainers sneakers boots boot sandals slippers dress dresses jeans trousers pants shorts skirt jacket jackets coat coats jumper jumpers sweater hoodie hoodies socks sock underwear hijab hijabs abaya abayas scarf scarves gloves hat hats cap
    suit suits tie belt kurta thobe uniform uniforms pyjamas swimwear primark tailor tailoring alterations drycleaning leggings`,
  health: `superdrug walgreens cvs shoppers specsavers health doctor doctors gp dentist dental medicine medicines medication pharmacy chemist hospital clinic prescription prescriptions optician glasses lenses vitamins tablets paracetamol physio physiotherapy therapy therapist checkup checkups blood test tests vaccine vaccines xray scan surgery bandages plasters
    cream inhaler hygienist filling eye`,
  baby: `baby nappies nappy diapers diaper formula wipes pram buggy pushchair babygrow`,
  childcare: `childcare nursery childminder babysitter babysitting nanny creche`,
  education: `waterstones foyles whsmith blackwells school schools tuition course courses class classes lesson lessons book books textbook textbooks exam exams university college madrasa madrasah tutor tutoring fees trip stationery kindergarten training workshop`,
  haircut: `haircut haircuts barber barbers salon hairdresser hairdressers hair beard trim shave nails manicure facial spa`,
  gifts: `gift gifts present presents birthday birthdays wedding weddings anniversary flowers bouquet card cards eidi eid christmas`,
  subscriptions: `subscription subscriptions netflix spotify disney icloud youtube prime audible magazine newspaper membership software licence license hosting domain`,
  cinema: `cinema movie movies film films theatre`,
  sports: `gym swimming swim football cricket tennis badminton golf yoga pilates fitness bowling climbing skating cycling running sport sports match matches stadium pool boxing karate judo`,
  travel: `holiday holidays hotel hotels hostel airbnb travel visa visas passport passports booking cruise resort tour tours excursion camping campsite`,
  hobby: `hobby hobbies toy toys game games console playstation xbox nintendo lego puzzle puzzles craft crafts art arts music guitar piano concert gig museum zoo aquarium fair funfair theme photography knitting wool yarn fishing bait`,
  sadaqah: `sadaqah sadaqa`, mosque: `mosque masjid jummah`, zakat: `zakat`, fitrah: `fitrah fitra`, qurbani: `qurbani udhiya`, charity: `charity donation donations orphan orphans fundraiser relief appeal`,
  fees: `overdraft commission interest`,
  pets: `vet vets pet pets dog dogs cat cats litter`,
};
/** Things that say what sort of thing it was, and who it was for. They settle no category by themselves. */
const PLAIN = `big small large little medium old fresh hot cold cheap second hand used spare extra good nice best red blue black white green brown pink grey silver family kids kid children child son daughter wife husband mum mom dad mother father mama papa baba ammi abbu ammu sister brother aunt uncle auntie grandma grandpa cousin cousins nephew niece
  friend friends neighbour neighbours colleague colleagues guest guests parents boy boys girl girls man men woman women people work office home house flat apartment room bathroom bedroom party event visit trip day out store market stall machine service services charge charges deposit fee fees fine fines penalty ticket tickets entry pass permit renewal delivery postage post stamps parcel
  order orders pack packs packet box boxes bottle bottles tin tins set pair piece pieces litre litres liter liters kilo kilos kg grams gram dozen month months week weeks year bill bills online local corner high street station centre center mall town city village road shared lunchtime evening morning half term summer winter spring autumn ramadan raffle prize printing photocopying photos photo frame key keys cutting
  birthday hire rental admin certificate legal solicitor lawyer accountant stuff things bits few everyone together leaving collection whip round shares share growth gain gains lent`;
const words = (text) => text.trim().split(/\s+/);
const single = (w) => w.replace(/'s$/, "").replace(/ies$/, "y").replace(/(?<=(?:ch|sh|x|ss))es$/, "").replace(/(?<=[a-z]{3})s$/, "");
const OF = new Map(Object.entries(LISTS).flatMap(([id, list]) => words(list).flatMap((w) => [[w, id], [single(w), id]])).reverse()), BARE = new Set(words(PLAIN).flatMap((w) => [w, single(w)]));

/** The category an everyday word belongs to, or "". */
export const categoryOfThing = (word) => OF.get(word) || OF.get(single(word)) || "";
/** Is this an everyday word for something bought, or for what sort it is or whom it is for? */
export const isThing = (word) => Boolean(categoryOfThing(word)) || BARE.has(word) || BARE.has(single(word));
