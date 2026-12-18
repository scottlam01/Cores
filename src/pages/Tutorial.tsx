import { useState } from 'react';
import { useNavigate } from "react-router";

import slide1 from '../assets/tutorial/tutorial-slide1.png';
import slide2 from '../assets/tutorial/tutorial-slide2.png';
import slide3 from '../assets/tutorial/tutorial_slide3.png';
import slide4 from '../assets/tutorial/tutorial_slide4.png';
import slide5 from '../assets/tutorial/tutorial_slide5.png';
import slide6 from '../assets/tutorial/tutorial_slide6.png';
import slide7 from '../assets/tutorial/tutorial_slide7.png';
import slide8 from '../assets/tutorial/tutorial_slide8.png';
import slide9 from '../assets/tutorial/tutorial_slide9.png';
import slide10 from '../assets/tutorial/tutorial_slide10.png';
import slide11 from '../assets/tutorial/tutorial_slide11.png';
import slide12 from '../assets/tutorial/tutorial_slide12.png';
import slide13 from '../assets/tutorial/tutorial_slide13.png';
import slide14 from '../assets/tutorial/tutorial_slide14.png';

const slideImages = [slide1, slide2, slide3, slide4, slide5, slide6, slide7, slide8, slide9, slide10, slide11, slide12, slide13, slide14];

const Tutorial = () => {
    const [currentSlide, setCurrentSlide] = useState(0);
    const navigate = useNavigate();
  
    const nextSlide = async () => {
      if (currentSlide < slideImages.length - 1) {
        setCurrentSlide((prev) => prev + 1);
      } else {
        await navigate('/home');
      }
    };
  
    const prevSlide = () => {
      if (currentSlide > 0) {
        setCurrentSlide((prev) => prev - 1);
      }
    };
  
    return (
        <div className="w-screen h-screen bg-[#030F1A] flex items-center justify-center relative">
        <img
          src={slideImages[currentSlide]}
          alt={`Slide ${currentSlide + 1}`}
          className="border border-cyan-400 w-[80vw] h-[80vh] object-contain"
        />
        {/* Left Arrow */}
        {currentSlide > 0 && (
          <button
            onClick={prevSlide}
            className="p-5 absolute left-4 bottom-10 text-white text-4xl bg-black bg-opacity-30 rounded-full p-2 hover:bg-opacity-60"
          >
            ◀
          </button>
        )}
  
        {/* Right Arrow */}
        <button
          onClick={nextSlide}
          className="p-5  absolute right-4 bottom-10 text-white text-4xl bg-black bg-opacity-30 rounded-full p-2 hover:bg-opacity-60"
        >
          ▶
        </button>
      </div>
    );
}

export default Tutorial;