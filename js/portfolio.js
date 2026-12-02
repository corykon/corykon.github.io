/*
    Author: Cory Fugate
    Date: 8/17/13
*/

var projectCards = Object.create(null);
var activeProject = null;
var projectRequest = null;
var gridScrollY = 0;
var navFades = [];
var animateProjectReturn = false;
var portfolioSlideTimer;

$('.work-item').each(function() {
    projectCards[this.hash] = this;
});

$(function(){

   // Project panels restore their own scroll position on same-document navigation.
   var nativeProjectNavigation = window.matchMedia('(max-width: 650px), (hover: none), (pointer: coarse)');
   window.history.scrollRestoration = nativeProjectNavigation.matches && !history.state?.portfolioFromGrid ? 'auto' : 'manual';
   window.addEventListener('popstate', navigateOnHashChange);
   window.addEventListener('hashchange', navigateOnHashChange);
   initializeMobileTabs();
   $(document).on('click', '.work-item', function(event) {
       if (event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
       event.preventDefault();
       if (activeProject === this) return;
       window.history.scrollRestoration = 'manual';
       window.history.replaceState({...history.state, portfolioGridY: window.scrollY}, '');
       window.history.pushState({portfolioFromGrid: true, portfolioGridY: window.scrollY}, '', this.hash);
       navigateToWorkItem(this, canSlidePortfolio());
   });
   navigateOnHashChange();
   document.documentElement.classList.remove('is-project-entry');
   $(document).on('click', '.back-to-port, .nav-links a.active, h1', function(event) {
       if (!activeProject || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
       event.preventDefault();
       if (nativeProjectNavigation.matches && history.state?.portfolioFromGrid) {
           if (animateProjectReturn) return;
           animateProjectReturn = true;
           history.back();
           return;
       }
       const home = new URL(location.href);
       home.searchParams.delete('portfolio-view');
       home.hash = '';
       history.pushState(null, '', home);
       navigateBackHome(canSlidePortfolio());
   });

   window.addEventListener('scroll', updateProjectScrollControls, {passive: true});
   window.addEventListener('resize', updateProjectScrollControls);
   var portfolioItem = document.getElementById('portfolio-item');
   if (portfolioItem) new ResizeObserver(updateProjectScrollControls).observe(portfolioItem);
   $(document).on('click', '.back-to-top', function() {
       $('#portfolio-item .back-to-port')[0].focus({preventScroll: true});
       window.scrollTo({
           top: 0,
           behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
       });
   });

   initializeContactDrawer();

   // Shared animation function for both hover and click events
   function startSkateboardAnimation(singleCycle) {
       var skateDiv = $('.skateboard');
       
       // Clear any existing animation first
       var existingTimeout = skateDiv.data('flipTimeout');
       skateDiv.data('frame', existingTimeout ? skateDiv.data('frame') : 1);
       if(existingTimeout) {
           clearTimeout(existingTimeout);
       }
       var frame = skateDiv.data('frame');
       var firstPass = true;
       var isAnimating = true;
       var shouldStopLooping = false;
       
       function animateFrame() {
           if (!isAnimating) return;
           
           skateDiv.css('background-image', 'url(resources/images/kickflip/kf' + frame + '.png)');
           
           // Check if we should stop looping (updated from element data)
           shouldStopLooping = skateDiv.data('shouldStopLooping');
           
           // If we should stop looping and we're back to frame 1, stop the animation
           if (shouldStopLooping && frame === 1 && !firstPass) {
               return; // End the animation on frame 1
           }
           
           // If this is a single cycle animation and we've completed one full cycle, stop
           if (singleCycle && frame === 1 && !firstPass) {
               return; // End the animation on frame 1 after one complete cycle
           }
           
           var delay;
           
           // If we're on frame 1, pause before starting the next pass (only for continuous loops)
           if (frame === 1 && !firstPass && !singleCycle) {
               delay = 500;
           } else if (frame === 8) {
                delay = 60;
           } else {
               // Calculate progressive delay: starts at 50ms, gradually increases to 75ms over frames 2-9
               // Formula: 50 + (25 * (frame-2) / 7) gives us a gradual increase from frame 2 to 9
               delay = 60 + (40 * ((frame - 2) / 7));
           }
           firstPass = false;
           frame++;
           if(frame > 9){
               frame = 1;
           }
           
           var flipTimeout = setTimeout(animateFrame, delay);
           skateDiv.data('flipTimeout', flipTimeout);
           skateDiv.data('frame', frame);
       }
       
       // Store the animation state on the element (reset flags for fresh start)
       skateDiv.data('isAnimating', true);
       skateDiv.data('shouldStopLooping', false);
       animateFrame(); // Start the animation
   }

   // on hover over the .signature-container, animate the kickflip by stepping through the 9 frames in the background image
   $('.signature-container').hover(function(){
       startSkateboardAnimation();
   }, function(){
       //on mouse out, let the animation finish its current cycle and end on frame 1
       $('.skateboard').data('shouldStopLooping', true);
   });

   // on click/tap on the .signature-container, trigger the skateboard animation
   $('.signature-container').on('click touchstart', function(e){
       e.preventDefault(); // Prevent any default behavior
       startSkateboardAnimation(true);
   });

});


// Keep the phone header and drawer mounted while navigating between the two tabs.
function initializeMobileTabs() {
    const shell = document.querySelector('.portfolio-page');
    const links = [...shell.querySelectorAll('.nav-links a')];
    const projectsPath = new URL('./', location.href).pathname;
    const aboutPath = new URL('about.html', location.href).pathname;
    const panels = {
        projects: [...shell.querySelectorAll('.portfolio-stage, .project-scroll-bar')],
        about: [...shell.querySelectorAll('#about-content')]
    };
    let current = panels.about.length ? 'about' : 'projects';
    let revision = 0;

    async function show(tab, push) {
        const request = ++revision;
        if (tab === current) return;
        const path = tab === 'about' ? aboutPath : projectsPath;
        try {
            if (!panels[tab].length) {
                const response = await fetch(path);
                if (!response.ok) throw new Error('Page unavailable');
                const page = new DOMParser().parseFromString(await response.text(), 'text/html');
                if (request !== revision) return;
                const nodes = [...page.querySelectorAll(tab === 'about' ? '#about-content' :
                    '.portfolio-stage, .project-scroll-bar')];
                if (!nodes.length) throw new Error('Page content unavailable');
                panels[tab] = nodes;
                shell.append(...nodes);
                if (tab === 'projects') {
                    shell.querySelectorAll('.work-item').forEach(card => { projectCards[card.hash] = card; });
                    new ResizeObserver(updateProjectScrollControls).observe(document.querySelector('#portfolio-item'));
                }
            }
            if (push) history.pushState(null, '', path);
            panels[current].forEach(node => { node.style.display = 'none'; });
            panels[tab].forEach(node => { node.style.removeProperty('display'); });
            current = tab;
            document.documentElement.classList.remove('is-document-transition');
            document.documentElement.classList.toggle('is-about-return', tab === 'projects');
            links.forEach((link, i) => {
                const active = (i === 0) === (tab === 'projects');
                link.classList.toggle('active', active);
                if (active) link.setAttribute('aria-current', 'page');
                else link.removeAttribute('aria-current');
            });
            links[0].href = projectsPath;
            if (push) window.scrollTo(0, 0);
        } catch {
            if (request === revision) location.assign(path);
        }
    }

    links.forEach((link, i) => link.addEventListener('click', event => {
        if (!matchMedia('(max-width: 650px)').matches || activeProject || location.hash ||
            event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        show(i === 0 ? 'projects' : 'about', true);
    }));
    window.addEventListener('popstate', () => {
        show(location.pathname === aboutPath ? 'about' : 'projects', false);
    });
}

function initializeContactDrawer() {
    const drawer = document.getElementById('sidebar');
    const main = document.getElementById('maincontent');
    const close = drawer.querySelector('.close');
    const form = document.getElementById('contact-form');
    const error = form.querySelector('.contact-error');
    const fallback = drawer.querySelector('.contact-fallback');
    const send = form.querySelector('button[type="submit"]');
    let opener;

    function closeDrawer() {
        drawer.inert = true;
        main.inert = false;
        main.classList.remove('slide-to-reveal-sb');
        opener.setAttribute('aria-expanded', 'false');
        const visibleTrigger = opener.getClientRects().length ? opener :
            Array.from(main.querySelectorAll('nav [aria-controls="sidebar"]'))
                .find(button => button.getClientRects().length);
        visibleTrigger?.focus({preventScroll: true});
        opener = null;
    }

    $('[aria-controls="sidebar"]').click(function(event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        event.stopPropagation();
        opener = this;
        opener.setAttribute('aria-expanded', 'true');
        main.classList.add('slide-to-reveal-sb');
        drawer.inert = false;
        close.focus({preventScroll: true});
        main.inert = true;
    });
    close.addEventListener('click', closeDrawer);
    document.addEventListener('click', event => {
        if (opener && !drawer.contains(event.target)) closeDrawer();
    });
    document.addEventListener('keydown', event => {
        if (opener && event.key === 'Escape') {
            event.preventDefault();
            closeDrawer();
        }
    });

    const emailClient = window.emailjs;
    if (!emailClient) {
        form.hidden = true;
        fallback.hidden = false;
        return;
    }
    emailClient.init({publicKey: 'KXAlwMWC4rYKeDTOl'});

    function updateSendButton() {
        send.classList.toggle('disabled', !form.checkValidity());
    }
    form.addEventListener('input', updateSendButton);
    updateSendButton();
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (send.disabled) return;
        send.disabled = true;
        error.textContent = '';
        fallback.hidden = true;
        try {
            form.elements.time.value = new Date().toLocaleString();
            await emailClient.sendForm('service_7idwwxe', 'template_acsd3kf', form);
            form.reset();
            updateSendButton();
            if (opener) closeDrawer();
            alert('Email sent. Thanks!');
        } catch {
            error.textContent = 'Message could not be sent. Try again or email me directly.';
            fallback.hidden = false;
        } finally {
            send.disabled = false;
        }
    });
}

function canSlidePortfolio() {
    return window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
}

function navigateOnHashChange() {
    var card = projectCards[window.location.hash];
    // A history traversal can dispatch both popstate and hashchange.
    if (card && card !== activeProject) {
        navigateToWorkItem(card, false);
    } else if (!card && activeProject) {
        if (Number.isFinite(history.state?.portfolioGridY)) gridScrollY = history.state.portfolioGridY;
        navigateBackHome(animateProjectReturn && canSlidePortfolio());
        animateProjectReturn = false;
    }
}

function navigateToWorkItem(card, animate){
    var page = document.querySelector('.portfolio-page');
    setPortfolioSlideState(page, animate);
    if (!animate) page.classList.add('skip-portfolio-transition');
    var workItem = card.getAttribute('data-workitem');
    var projectMeta = $(card).find('.project-meta > span').get()
        .map(function(part) { return part.textContent.trim() + '.'; }).join(' ');
    var stickyTitle = $('.project-scroll-title').text($(card).find('h3').text().trim());
    $('.project-scroll-meta').text(projectMeta);
    var content = $('#portfolio-item-content');
    var project = $('#portfolio-item');
    var loading = project.find('.project-loading');

    if (projectRequest) projectRequest.abort();
    var leavingGrid = !activeProject;
    var previousY = window.scrollY;
    if (leavingGrid) gridScrollY = previousY;
    activeProject = card;
    var grid = $('#portfolio-grid');
    grid.addClass('show-item').attr('inert', '');
    project.css('top', '');
    content.empty().attr('aria-busy', 'true');
    project.addClass('show-item is-loading').removeAttr('inert');
    loading.prop('hidden', false);
    if (!document.documentElement.classList.contains('is-project-entry')) {
        $('.back-to-port')[0].focus({preventScroll: true});
    }
    scrollDuringSlide(0, previousY, animate);
    // Position the departing panel at the same visual offset after changing scroll.
    if (leavingGrid) grid.css('top', animate ? window.scrollY - gridScrollY : '');
    updateProjectScrollControls();
    finishPortfolioViewChange(page, animate);

    projectRequest = $.get('port-items/' + workItem + '.html')
        .done(function(markup) {
            if (projectCards[window.location.hash] !== card) return;
            content.html(markup).find('.item-detail').text(projectMeta);
            var heading = content.find('h2').first().clone();
            heading.find('.item-detail').remove();
            var title = heading.text().trim();
            if (title) stickyTitle.text(title);
            initializeCarousels();
        })
        .fail(function(_, status) {
            if (status !== 'abort' && projectCards[window.location.hash] === card) {
                content.text('This project could not be loaded. Go back and try again.');
            }
        })
        .always(function() {
            if (projectCards[window.location.hash] !== card) return;
            project.removeClass('is-loading');
            loading.prop('hidden', true);
            content.removeAttr('aria-busy');
        });
}

function navigateBackHome(animate){
    var page = document.querySelector('.portfolio-page');
    setPortfolioSlideState(page, animate);
    if (!animate) page.classList.add('skip-portfolio-transition');
    if (projectRequest) projectRequest.abort();
    var card = activeProject;
    activeProject = null;
    var projectScrollY = window.scrollY;
    var project = $('#portfolio-item');
    project.removeClass('show-item').attr('inert', '');
    $('#portfolio-grid').css('top', '').removeClass('show-item').removeAttr('inert');
    scrollDuringSlide(gridScrollY, projectScrollY, animate);
    updateProjectScrollControls();
    project.css('top', animate ? window.scrollY - projectScrollY : '');
    finishPortfolioViewChange(page, animate);
    restorePortfolioCardFocus(card);
}

function restorePortfolioCardFocus(card) {
    card.focus({preventScroll: true});
    if (document.activeElement === card) {
        card.classList.add('restored-focus');
        card.addEventListener('blur', function() {
            card.classList.remove('restored-focus');
        }, {once: true});
    }
}

function setPortfolioSlideState(page, animate) {
    var root = document.documentElement;
    clearTimeout(portfolioSlideTimer);
    root.classList.toggle('is-portfolio-sliding', animate);
    if (animate) {
        var duration = parseFloat(getComputedStyle(page).getPropertyValue('--portfolio-slide-duration'));
        portfolioSlideTimer = setTimeout(function() {
            root.classList.remove('is-portfolio-sliding');
        }, duration);
    }
}

function finishPortfolioViewChange(page, animate) {
    if (animate) return;
    // Commit the destination layout before re-enabling transitions.
    page.getBoundingClientRect();
    page.classList.remove('skip-portfolio-transition');
}

function updateProjectScrollControls() {
    var scrolled = Boolean(activeProject) && window.scrollY > 100;
    $('.project-scroll-bar').each(function() {
        var selector = this.classList.contains('project-scroll-header') ? '.back-to-port' : '.back-to-top';
        var visible = scrolled && !Array.from(document.querySelectorAll('#portfolio-item ' + selector))
            .some(function(button) {
                if (!button.getClientRects().length) return false;
                var bounds = button.getBoundingClientRect();
                return bounds.bottom > 0 && bounds.top < window.innerHeight;
            });
        this.classList.toggle('is-visible', visible);
        this.inert = !visible;
    });
}

function scrollDuringSlide(targetY, previousY, animate = true) {
    var nav = document.querySelector('.portfolio-page > nav');
    if (window.scrollY !== targetY) window.scrollTo(0, targetY);
    navFades.forEach(function(animation) { animation.cancel(); });
    navFades = [];
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var after = nav.getBoundingClientRect();

    var wasVisible = after.bottom + window.scrollY - previousY > 0;
    var isVisible = after.bottom > 0;
    if (wasVisible === isVisible) return;

    // Keep the departing navbar in its old viewport position while it fades.
    var offset = isVisible ? 0 : window.scrollY - previousY;
    var styles = getComputedStyle(nav);
    var transform = 'translateY(' + offset + 'px)';
    var timing = {
        duration: parseFloat(styles.getPropertyValue('--portfolio-slide-duration')),
        easing: styles.getPropertyValue('--portfolio-slide-easing').trim()
    };
    var background = styles.backgroundColor;
    navFades = [
        nav.animate([
            {backgroundColor: wasVisible ? background : 'transparent', transform: transform},
            {backgroundColor: isVisible ? background : 'transparent', transform: transform}
        ], timing),
        nav.firstElementChild.animate([
            {opacity: Number(wasVisible)},
            {opacity: Number(isVisible)}
        ], timing)
    ];
}

// Initialize image carousels for dynamically loaded content
function initializeCarousels() {
    $('.image-carousel').each(function() {
        const carousel = $(this);
        const images = carousel.find('.carousel-image');
        const prevBtn = carousel.find('.carousel-btn.prev');
        const nextBtn = carousel.find('.carousel-btn.next');
        const indicators = carousel.find('.carousel-indicators span');
        let currentIndex = 0;

        // Get the container width
        const containerWidth = carousel.find('.carousel-container').width();

        // Wrap each image in a slide div and then wrap all in track
        images.each(function() {
            $(this).wrap(`<div class="carousel-slide" style="width: ${containerWidth}px;"></div>`);
        });
        const slides = carousel.find('.carousel-slide');
        slides.wrapAll('<div class="carousel-track"></div>');
        const track = carousel.find('.carousel-track');

        // Ensure track starts at 0 position
        track.css('transform', 'translateX(0px)');

        function showImage(index) {
            // Calculate the center position dynamically based on number of images
            const centerPosition = Math.floor(images.length / 2);
            const translateX = containerWidth * (centerPosition - index);
            track.css('transform', `translateX(${translateX}px)`);
            
            // Update indicators
            indicators.removeClass('active');
            indicators.eq(index).addClass('active');
            
            // Update button states
            prevBtn.prop('disabled', index === 0);
            nextBtn.prop('disabled', index === images.length - 1);
        }

        // Initialize first image
        showImage(0);

        // Previous button click
        prevBtn.on('click', function() {
            if (currentIndex > 0) {
                currentIndex--;
                showImage(currentIndex);
            }
        });

        // Next button click
        nextBtn.on('click', function() {
            if (currentIndex < images.length - 1) {
                currentIndex++;
                showImage(currentIndex);
            }
        });

        // Indicator clicks
        indicators.on('click', function() {
            currentIndex = $(this).index();
            showImage(currentIndex);
        });
    });
}

//Mobile Browser Detection (from http://detectmobilebrowsers.com/)
(function(a){(jQuery.browser=jQuery.browser||{}).mobile=/(android|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|mobile.+firefox|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows (ce|phone)|xda|xiino/i.test(a)||/1207|6310|6590|3gso|4thp|50[1-6]i|770s|802s|a wa|abac|ac(er|oo|s\-)|ai(ko|rn)|al(av|ca|co)|amoi|an(ex|ny|yw)|aptu|ar(ch|go)|as(te|us)|attw|au(di|\-m|r |s )|avan|be(ck|ll|nq)|bi(lb|rd)|bl(ac|az)|br(e|v)w|bumb|bw\-(n|u)|c55\/|capi|ccwa|cdm\-|cell|chtm|cldc|cmd\-|co(mp|nd)|craw|da(it|ll|ng)|dbte|dc\-s|devi|dica|dmob|do(c|p)o|ds(12|\-d)|el(49|ai)|em(l2|ul)|er(ic|k0)|esl8|ez([4-7]0|os|wa|ze)|fetc|fly(\-|_)|g1 u|g560|gene|gf\-5|g\-mo|go(\.w|od)|gr(ad|un)|haie|hcit|hd\-(m|p|t)|hei\-|hi(pt|ta)|hp( i|ip)|hs\-c|ht(c(\-| |_|a|g|p|s|t)|tp)|hu(aw|tc)|i\-(20|go|ma)|i230|iac( |\-|\/)|ibro|idea|ig01|ikom|im1k|inno|ipaq|iris|ja(t|v)a|jbro|jemu|jigs|kddi|keji|kgt( |\/)|klon|kpt |kwc\-|kyo(c|k)|le(no|xi)|lg( g|\/(k|l|u)|50|54|\-[a-w])|libw|lynx|m1\-w|m3ga|m50\/|ma(te|ui|xo)|mc(01|21|ca)|m\-cr|me(rc|ri)|mi(o8|oa|ts)|mmef|mo(01|02|bi|de|do|t(\-| |o|v)|zz)|mt(50|p1|v )|mwbp|mywa|n10[0-2]|n20[2-3]|n30(0|2)|n50(0|2|5)|n7(0(0|1)|10)|ne((c|m)\-|on|tf|wf|wg|wt)|nok(6|i)|nzph|o2im|op(ti|wv)|oran|owg1|p800|pan(a|d|t)|pdxg|pg(13|\-([1-8]|c))|phil|pire|pl(ay|uc)|pn\-2|po(ck|rt|se)|prox|psio|pt\-g|qa\-a|qc(07|12|21|32|60|\-[2-7]|i\-)|qtek|r380|r600|raks|rim9|ro(ve|zo)|s55\/|sa(ge|ma|mm|ms|ny|va)|sc(01|h\-|oo|p\-)|sdk\/|se(c(\-|0|1)|47|mc|nd|ri)|sgh\-|shar|sie(\-|m)|sk\-0|sl(45|id)|sm(al|ar|b3|it|t5)|so(ft|ny)|sp(01|h\-|v\-|v )|sy(01|mb)|t2(18|50)|t6(00|10|18)|ta(gt|lk)|tcl\-|tdg\-|tel(i|m)|tim\-|t\-mo|to(pl|sh)|ts(70|m\-|m3|m5)|tx\-9|up(\.b|g1|si)|utst|v400|v750|veri|vi(rg|te)|vk(40|5[0-3]|\-v)|vm40|voda|vulc|vx(52|53|60|61|70|80|81|83|85|98)|w3c(\-| )|webc|whit|wi(g |nc|nw)|wmlb|wonu|x700|yas\-|your|zeto|zte\-/i.test(a.substr(0,4))})(navigator.userAgent||navigator.vendor||window.opera);
