# LaserTagWithMachineLearning

Link to it running: tuckermk.github.io/lasertag/public
Link to video running it at 10x speed: 
P5JS little laser tag program one team has machine learning, specifically TensorFlow.

This project stems from an older idea and the desire to make machine learning enemies in games in future. Made this initially from an assignment that I made the little game of laser tag between 2 teams and decided to evolve it so that 1 team (red) has machine learning behind it. I could set it up so that the other team (blue) could also do it but I wanted a clear difference between with and without. This project as compared to my first attempt at machine learning has it running a group of players instead of just the one of my snake game, it can also run in browser and because I wrote the inital game in javascript I decided to try this learning model in javascript specifically TensorFlow.

To go a bit more in depth on the game. 
    Line of sight matters each character can see in the front 90 degree arch (45 to each side from direct front)
    Each does a 1D6 of damage with LoS and Damage Checks happening at each second mark (at 1x speed)
    Each player has 10 hp and has no max targets it can shoot at
    Blue moves to a random angle at a random interval (between 1/4 of second and 5/6 of a second (between frames 6 and 25 after last move))
    Red turns every 3 frames on a much smoother path either .2 and .6 radians from where it is pointing based on the machine
    Walls are randomly made each restart 


AI usage is focused around the math I didnt want to write such as line of sight and collision, its labeled in the comments of the code where exactly. otherwise helped with bugfixing